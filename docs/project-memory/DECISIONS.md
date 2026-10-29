# Academic Hub — Architecture Decision Records (DECISIONS)

**Baseline Git Commit:** `79f43e2`  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)

Acest document înregistrează deciziile arhitecturale majore ale proiectului Academic Hub, separând deciziile deja aplicate în cod (`[IMPLEMENTAT]`) de deciziile arhitecturale pentru evoluția SaaS (`[PLANIFICAT]`).

---

## ADR-001: Stocare Local-First pentru Datele Academice și Documentele de Curs
- **Statut**: `[IMPLEMENTAT]`
- **Context**: Studenții descarcă suporturi de curs (PDF, prezentări, arhive) și își organizează sarcinile și ciornele de teme. Stocarea acestor fișiere într-un cloud centralizat ar genera costuri mari de stocare/trafic și riscuri juridice ridicate privind redistribuirea materialelor purtătoare de drepturi de autor ale cadrelor didactice.
- **Decizie**: Toate cursurile, secțiunile, activitățile, documentele descărcate și ciornele de teme sunt stocate exclusiv local în browserul utilizatorului (`localStorage` și `IndexedDB` cu tranzacții atomice peste `metadata` și `bytes` în `src/data/documentStorage.ts`).
- **Consecințe**:
  - Cost zero de stocare cloud pentru fișierele grele (până la 50 MiB/upload local, 20 MiB/fișier extensie, 250 MiB/ZIP).
  - Notă: Această decizie tehnică reduce expunerea, dar **nu garantează automat conformitatea GDPR sau copyright**, care necesită în continuare termeni legali și verificări juridice (vezi `LEGAL_COMPLIANCE.md`).

---

## ADR-002: Arhitectura Extensiei Chrome MV3 fără Acces la Cookie-uri și cu Consimțământ Explicit
- **Statut**: `[IMPLEMENTAT]`
- **Context**: Integrarea cu `https://elearning.unitbv.ro/` trebuie să extragă structura cursurilor și să descarce fișierele permise studentului fără a compromite securitatea sesiunii Moodle.
- **Decizie**:
  - Extensia (`extension/manifest.json`, `v0.6.0`) folosește exclusiv permisiunile `["scripting", "storage"]` și CSP `connect-src 'none'`.
  - Descărcările se execută în contextul tab-ului activ prin `extension/download-in-page.js` (`credentials: 'same-origin'`), cu verificare de magic bytes și calcul SHA-256 înainte de transferul chunked către aplicația web.
  - Transferul folosește coduri UUID one-time cu expirare la 10 minute și necesită consimțământul explicit al utilizatorului în `src/pages/ExtensionImport.tsx`.
- **Consecințe**: Extensia nu citește cookie-uri de sesiune, nu stochează parole Moodle și nu face apeluri de rețea din fundal către servere externe.

---

## ADR-003: Înghețarea Predării Automate a Temelor (`directSubmission: false`)
- **Statut**: `[IMPLEMENTAT]`
- **Context**: Automatizarea trimiterii temelor către Moodle prezintă riscuri majore: posibile erori de predare la termen, încălcarea regulilor universitare și lipsa unei confirmări oficiale garantate.
- **Decizie**: Contractul `SUBMISSION_CAPABILITIES` (`src/assignments/submissionPolicy.ts` și `extension/submission-capabilities.js`) este înghețat cu `Object.freeze({ version: 1, mode: 'official-page', directSubmission: false, statusVerification: false, reason: 'authorization-not-configured' })`. Ciornele se pregătesc local într-o bază `IndexedDB` separată (`academic-hub-assignment-drafts`), iar predarea finală se face manual de către student pe pagina oficială Moodle.
- **Consecințe**: Elimină riscul predărilor automate eșuate și păstrează separarea între arhivele ZIP de curs și ciornele de teme.

---

## ADR-004: Izolarea Spațiilor de Lucru (`guest` vs. `account:<userId>`) și Gardul `AH-001`
- **Statut**: `[IMPLEMENTAT]`
- **Context**: Pe același browser pot lucra atât un utilizator neautentificat (`guest`), cât și unul sau mai mulți utilizatori autentificați prin Supabase Auth. Operațiunile asincrone de durată (descărcări batch, generare ZIP) începute într-o sesiune nu trebuie să scrie date după logout sau schimbarea contului.
- **Decizie**:
  - Spațiile de lucru sunt izolate prin plicuri `localStorage` (`academic-hub-account:<userId>:state-v1`) și baze `IndexedDB` dedicate per utilizator (`src/data/workspace.ts`).
  - Toate fluxurile asincrone sunt legate la `WorkspaceLifetime` (`src/data/workspaceLifetime.ts`, `AH-001`), care invalidează generația activă și declanșează `AbortError` imediat la schimbarea contului sau la deconectare.
- **Consecințe**: Previne contaminarea datelor între conturi și salvarea întârziată a fișierelor după închiderea sesiunii.

---

## ADR-005: Evoluția către Arhitectura Hybrid SaaS și Academic AI Router
- **Statut**: `[PLANIFICAT]`
- **Context**: Obiectivul de business prevede transformarea Academic Hub într-o platformă SaaS comercială cu abonamente (`Free`, `Pro`, `Ultra`), **Academic AI Router**, gestiunea creditelor/tokenurilor și partajarea veniturilor (40% AI / 20% universități / 40% business). Aceste funcții nu pot fi securizate doar în client.
- **Decizie Planificată**:
  1. **Păstrarea documentelor pe client**: Cursurile și fișierele descărcate rămân local în `IndexedDB`.
  2. **Introducerea unui Backend Comercial în Faza 11**: Se va utiliza o infrastructură server-side (de ex. Supabase Edge Functions + Postgres RLS) dedicată strict pentru: starea abonamentelor (`Free`/`Pro`/`Ultra`), registrul imutabil de credite AI, rutarea cererilor către furnizorii LLM prin **Academic AI Router**, procesarea plăților și rapoartele financiare.
  3. **Actualizarea regulii din `GEMINI.md` la momentul Fazei 11**: Regula actuală „No Custom Backend / No Cloud Data Sync” rămâne activă pentru toate datele academice și fișierele studentului, urmând a fi nuanțată în Faza 11 exclusiv pentru serviciile comerciale și AI server-side.
- **Consecințe**: Permite monetizarea sigură și controlul strict al costurilor cu tokenurile, fără a transforma platforma într-un depozit cloud de materiale universitare.

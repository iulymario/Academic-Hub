# Academic Hub — Complete Product & Engineering Roadmap

**Baseline Git Commit:** `79f43e2`  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)  
**Status Note:** Fazele 1–8.4A sunt `[IMPLEMENTAT]` în cod (cu 504 teste unice trecute documentate pe baseline-ul `79f43e2`). Fazele 9–15 de mai jos reprezintă planificarea viitoare (`[IMPLEMENTAT / NEVERIFICAT LIVE]` pentru validarea E2E din Faza 9 și `[PLANIFICAT]` pentru toate funcțiile noi din Fazele 9–15). Toate estimările de durată și parametrii de cost/credite sunt **valori provizorii**.

---

## Separarea Macro-Etapelor de Dezvoltare

1. **ETAPA I — Consolidare MVP Local-First & Fundație Comercială SaaS (Fazele 9–12)**: Validarea live a produsului existent, verificarea condițiilor legale și construirea infrastructurii server-side pentru abonamente (`Free`/`Pro`/`Ultra`), credite AI și **Academic AI Router**.
2. **ETAPA II — Lansarea Comercială Publică în România (Fazele 13–14)**: Plăți, facturare fiscală în România, publicarea extensiei în Chrome Web Store, lansarea comercială și inițierea parteneriatelor universitare în România.
3. **ETAPA III — Extinderea Internațională în Etape (Faza 15)**: Generalizarea multi-universitate și multi-LMS, localizare extinsă și conformitate fiscală/juridică internațională.

---

## ETAPA I — CONSOLIDARE MVP & FUNDAȚIE COMERCIALĂ SAAS

### Faza 9 — Validare Live MVP (E2E) & Audit de Securitate, GDPR și Drepturi de Autor
- **Statut**: `[IMPLEMENTAT / NEVERIFICAT LIVE]` (pentru testarea E2E a codului existent) + `[PLANIFICAT]` (pentru auditul juridic/GDPR/copyright formal).
- **Obiectiv și funcționalități**:
  - Rularea și verificarea manuală E2E a extensiei Chrome `v0.6.0` pe `https://elearning.unitbv.ro/` într-o sesiune reală de student (detecție cursuri, Smart Sync, Sync All, Folder Sync, descărcare documente și Batch ZIP).
  - Verificarea fluxului complet Supabase Auth (înregistrare, confirmare email PKCE, recuperare parolă) pe un proiect Supabase live.
  - Realizarea auditului de securitate tehnică și pregătirea documentației legale inițiale (Politica de Confidențialitate GDPR, Termeni și Condiții, politica privind drepturile de autor asupra materialelor stocate local în browser).
- **Dependențe**: Baseline-ul actual (`79f43e2`, Faza 8.4A), proiect Supabase activ, cont real de student UNITBV pentru testare manuală.
- **Prioritate**: **Critică (P0 — Prima fază recomandată)**.
- **Dificultate**: Medie.
- **Durată orientativă (provizorie)**: 1–2 săptămâni.
- **Teste și criterii de finalizare**:
  - Re-executarea cu aprobare a suitei automate (504 teste unice, `typecheck`, `build`) și confirmarea a 0 regresii.
  - Completarea raportului de testare live E2E pe Moodle UNITBV și Supabase Auth.
  - Redactarea și revizuirea documentelor ToS și Privacy Policy înainte de deschiderea accesului public.
- **Riscuri și obligații legale relevante**:
  - Arhitectura local-first reduce suprafața de risc, dar **nu garantează automat conformitatea GDPR sau copyright** fără informarea transparentă a utilizatorilor (Art. 13 GDPR) și fără revizuire juridică.
  - Posibile variații de markup HTML în temele Moodle folosite de diferite facultăți.

---

### Faza 10 — Verificarea Condițiilor Legale Moodle/Universități & Cadrul de Parteneriat
- **Statut**: `[PLANIFICAT]`
- **Obiectiv și funcționalități**:
  - Verificarea regulamentelor de utilizare a platformelor e-learning universitare (începând cu UNITBV) și analiza condițiilor legale pentru modul actual (user-agent local declanșat manual de student în propriul browser) vs. integrarea instituțională.
  - Definirea cadrului juridic și tehnic pentru **Parteneriate cu Universități** (acorduri B2B2C, integrare oficială Moodle API / LTI acolo unde universitatea aprobă, și mecanismul de alocare propus de **20% din venituri către universitățile partenere**).
  - Verificarea regimului drepturilor de autor (Legea nr. 8/1996 și Directiva UE 2019/790) pentru procesarea asistată de AI a notițelor și documentelor selectate de student.
- **Dependențe**: Faza 9.
- **Prioritate**: **Critică (P0)**.
- **Dificultate**: Ridicată (necesită validare juridică și dialog instituțional).
- **Durată orientativă (provizorie)**: 2–4 săptămâni (poate rula în paralel cu Faza 11).
- **Teste și criterii de finalizare**:
  - Opinie juridică / checklist de conformitate validat privind termenii platformelor universitare și drepturile de autor.
  - Model de acord de parteneriat universitar (inclusiv DPA — Data Processing Agreement și clauze de revenue-share 20%).
  - Păstrarea politicii `directSubmission: false` (interzicerea predării automate a temelor).
- **Riscuri și obligații legale relevante**:
  - Lipsa unei aprobări explicite din partea unei universități împiedică folosirea mărcii/siglei instituției în scop comercial (numele poate fi folosit doar descriptiv conform limitelor legale până la semnarea unui parteneriat).
  - Materialele de curs nu pot fi încărcate într-o bază de date comună accesibilă altor studenți.

---

### Faza 11 — Backend Comercial, Infrastructură și Abonamente (`Free`, `Pro`, `Ultra`)
- **Statut**: `[PLANIFICAT]`
- **Obiectiv și funcționalități**:
  - Construirea backend-ului comercial (de ex. Supabase Edge Functions + tabele Postgres securizate prin Row Level Security — RLS) strict pentru conturi comerciale, abonamente, balanța de credite AI și auditul tranzacțiilor.
  - Implementarea celor 3 niveluri de abonament: **`Free`**, **`Pro`** și **`Ultra`** (drepturi de acces, limite de credite lunare, reguli de expirare/rollover).
  - Păstrarea neschimbată a regulii conform căreia cursurile, documentele descărcate și ciornele de teme rămân stocate local în browser (`IndexedDB` / `localStorage`), fără sincronizare CRUD în cloud a fișierelor academice.
- **Dependențe**: Faza 9 (Supabase Auth confirmat live).
- **Prioritate**: **Înaltă (P1)**.
- **Dificultate**: Ridicată.
- **Durată orientativă (provizorie)**: 3–4 săptămâni.
- **Teste și criterii de finalizare**:
  - Teste de securitate RLS (niciun client nu își poate modifica direct planul `Free`/`Pro`/`Ultra` sau soldul de credite din browser; mutațiile se fac exclusiv prin funcții server-side autorizate).
  - Teste unitare și de integrare pentru stările abonamentelor în UI (bilingv `RO`/`EN`).
  - Actualizarea controlată a `GEMINI.md` pentru a reflecta separarea dintre datele academice locale și metadatele comerciale server-side.
- **Riscuri și obligații legale relevante**:
  - Izolarea strictă a cheilor secrete server-side (niciodată expuse în variabile `VITE_`; `assertPublicKeyOnly` rămâne obligatoriu).
  - Minimizarea datelor personale stocate în baza de date comercială (Art. 5 GDPR).

---

### Faza 12 — Academic AI Router și Gestionarea Creditelor / Costurilor cu Tokenurile
- **Statut**: `[PLANIFICAT]`
- **Obiectiv și funcționalități**:
  - Implementarea **Academic AI Router** în backend, capabil să clasifice dificultatea și tipul sarcinii academice (ex. extragere termeni/flashcards vs. rezumat de curs vs. demonstrații matematice/algoritmice complexe) și să selecteze modelul AI adecvat (`Tier-Lite`, `Tier-Standard`, `Tier-Reasoning/Pro`).
  - Sistem tranzacțional de gestionare a creditelor AI și a costurilor cu tokenurile (rezervare pre-apel / `hold`, contorizare exactă `input` + `output` tokens la finalul răspunsului, decontare atomică în ledger).
  - Mecanisme de protecție a marjei comerciale astfel încât costul total al API-urilor AI să se încadreze în plafonul propus de **40% din veniturile abonamentului**.
- **Dependențe**: Faza 11 (infrastructura backend și sistemul de abonamente `Free`/`Pro`/`Ultra`).
- **Prioritate**: **Înaltă (P1)**.
- **Dificultate**: Ridicată.
- **Durată orientativă (provizorie)**: 3–4 săptămâni.
- **Teste și criterii de finalizare**:
  - Teste automate pentru clasificatorul de dificultate al routerului AI și fallback-ul între modele în caz de indisponibilitate/timeout.
  - Teste de concurență pe ledger-ul de credite (prevenirea soldului negativ la cereri paralele și anularea curată prin `WorkspaceLifetime` la deconectare).
  - Verificarea contractelor API ale furnizorilor AI selectați privind retenția datelor.
- **Riscuri și obligații legale relevante**:
  - **Nu se poate presupune că furnizorii AI garantează Zero Data Retention în mod implicit**; trebuie verificate și configurate explicit contractele comerciale (Data Processing Addendum), nivelurile de API (paid/enterprise tier) și setările de opt-out din antrenare pentru fiecare furnizor înainte de trimiterea oricărui fragment de curs.
  - Obligații de transparență conform **EU AI Act** (marcarea răspunsurilor generate de AI și prevenirea halucinațiilor prin citarea paragrafelor din documentul local).

---

## ETAPA II — LANSAREA COMERCIALĂ PUBLICĂ ÎN ROMÂNIA

### Faza 13 — Plăți, Facturare, Administrare și Rapoarte Financiare
- **Statut**: `[PLANIFICAT]`
- **Obiectiv și funcționalități**:
  - Integrarea procesatorului de plăți (de ex. Stripe Checkout, Customer Portal și Webhooks verificate criptografic) pentru abonamentele `Pro` și `Ultra` în RON și EUR.
  - Integrarea facturării automate conforme cu legislația din România (emitere facturi fiscale, integrare serviciu de facturare / RO e-Factura ANAF conform cerințelor fiscale aplicabile).
  - Panou de administrare și raportare financiară care urmărește în timp real împărțirea veniturilor conform ipotezei de alocare (**40% buget AI/tokenuri, 20% universități partenere, 40% business/owner înainte de alte cheltuieli și taxe**).
- **Dependențe**: Fazele 11 și 12.
- **Prioritate**: **Înaltă (P1)**.
- **Dificultate**: Medie–Ridicată.
- **Durată orientativă (provizorie)**: 3 săptămâni.
- **Teste și criterii de finalizare**:
  - Teste de idempotență pentru webhook-urile de plată (activare abonament, reînnoire lunară, eșec plată, downgrade, rambursare).
  - Verificarea generării corecte a rapoartelor contabile și a rapoartelor de decont pentru universități.
- **Riscuri și obligații legale relevante**:
  - Respectarea legislației privind protecția consumatorilor în România și UE (OUG 34/2014 — informarea precontractuală, dreptul de retragere de 14 zile și condițiile de renunțare expresă la pornirea consumului imediat de credite digitale/AI).
  - Conformitatea fiscală și contabilă în România (TVA, impozit pe venit/profit).

---

### Faza 14 — Lansarea Inițială în România & Parteneriate Universitare Pilot
- **Statut**: `[PLANIFICAT]`
- **Obiectiv și funcționalități**:
  - Publicarea extensiei Chrome în **Chrome Web Store** și actualizarea `externally_connectable` în `extension/manifest.json` pentru domeniul HTTPS de producție.
  - Lansarea comercială inițială în România, pornind de la studenții UNITBV și extinzând suportul către alte universități din România care utilizează Moodle.
  - Semnarea și operaționalizarea primelor parteneriate oficiale cu universități din România (aplicând alocarea propusă de 20% din veniturile generate de studenții universității partenere).
- **Dependențe**: Fazele 9, 10, 11, 12 și 13 finalizate și verificate.
- **Prioritate**: **Înaltă (P1)**.
- **Dificultate**: Medie–Ridicată.
- **Durată orientativă (provizorie)**: 4–6 săptămâni.
- **Teste și criterii de finalizare**:
  - Aprobarea extensiei la revizuirea Chrome Web Store.
  - Testare E2E în producție pe domeniul HTTPS live (autentificare, sincronizare, plată abonament, utilizare AI Router, emitere factură).
  - Monitorizare stabilitate, erori și încadrare în plafonul de 40% cost AI.
- **Riscuri și obligații legale relevante**:
  - Respectarea politicilor Chrome Web Store Developer Program (utilizare minimă a permisiunilor și politică de confidențialitate publică).
  - Respectarea contractelor instituționale semnate cu universitățile partenere.

---

## ETAPA III — EXTINDEREA INTERNAȚIONALĂ ÎN ETAPE

### Faza 15 — Extinderea Internațională în Etape (UE, UK și Global)
- **Statut**: `[PLANIFICAT]`
- **Obiectiv și funcționalități**:
  - **Etapa 15A (Uniunea Europeană — ecosistemul Moodle)**: Generalizarea extensiei prin `optional_host_permissions` pentru a permite studenților conectarea la orice domeniu Moodle universitar aprobat din UE; adăugarea de noi limbi în sistemul `i18next` (`DE`, `FR`, `ES`, `IT`) păstrând arhitectura de paritate a cheilor; activarea regimului TVA intracomunitar (UE OSS — One Stop Shop).
  - **Etapa 15B (UK, America de Nord și Alte Platforme LMS)**: Dezvoltarea de adaptoare modulare pentru Canvas LMS, Blackboard și Brightspace; suport multi-valută (`EUR`, `GBP`, `USD`) și parteneriate cu universități internaționale.
- **Dependențe**: Faza 14 validată comercial și tehnic în România.
- **Prioritate**: **Medie (P2 — Post-lansare România)**.
- **Dificultate**: Ridicată.
- **Durată orientativă (provizorie)**: 8–12+ săptămâni (împărțite pe valuri regionale).
- **Teste și criterii de finalizare**:
  - Suite de teste pe DOM-uri Moodle internaționale (temele standard Boost/Classic) și pe adaptoarele LMS noi.
  - Teste de paritate i18n pentru fiecare limbă nou adăugată și formatare corectă a fusurilor orare locale (înlocuind/extinzând `Europe/Bucharest` cu fusul orar al universității studentului).
- **Riscuri și obligații legale relevante**:
  - Conformitate fiscală multi-jurisdicțională (TVA OSS în UE, UK VAT, US Sales Tax).
  - Reglementări educaționale și de confidențialitate internaționale (ex. UK GDPR, FERPA în SUA) și termenii specifici ai fiecărei universități externe.

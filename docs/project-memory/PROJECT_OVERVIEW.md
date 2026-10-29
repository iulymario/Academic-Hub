# Academic Hub — Project Overview

**Document Status:** Baseline Memory (`79f43e2`)  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)  
**Scope:** Multi-agent permanent context for Gemini, Claude, and Antigravity

---

## 1. Viziune și Obiectiv Strategic

**Academic Hub** este o aplicație educațională concepută inițial ca un spațiu de lucru academic local-first pentru studenți (cu integrare dedicată pentru platforma Moodle a Universității Transilvania din Brașov — UNITBV), având ca obiectiv evoluția către o **platformă educațională SaaS comercială**, lansată inițial în România și extinsă ulterior internațional în etape.

Scopul acestui director (`docs/project-memory/`) este de a păstra memoria permanentă a arhitecturii, stării curente, deciziilor și planului de dezvoltare, astfel încât agenții AI (**Gemini**, **Claude**, **Antigravity**) și dezvoltatorii să poată continua proiectul fără pierderea contextului istoric.

---

## 2. Clasificarea Stării Arhitecturale

Toate componentele din Academic Hub sunt împărțite strict în trei categorii:

1. **`[IMPLEMENTAT]`**: Funcționalități prezente în codul sursă (`src/`, `extension/`) și acoperite de suita de teste din depozit (`tests/`).
   - *Validare anterioară documentată (pe baseline-ul Git `79f43e2`)*: **504 teste unice trecute, 0 eșuate, `typecheck` și `build` reușite** (conform auditului documentat în `docs/ACADEMIC-HUB-AUDIT.md`).
   - *Verificare în sesiunea curentă*: Audit static read-only al codului, configurațiilor și testelor (fără rularea testelor sau a build-ului în această sesiune).
2. **`[IMPLEMENTAT / NEVERIFICAT LIVE]`**: Funcționalități implementate și testate prin simulări (`jsdom`, `fake-indexeddb`, mock-uri), dar care depind de un mediu extern real pentru validare end-to-end (încărcarea extensiei unpacked în Chrome pe sesiunea live `https://elearning.unitbv.ro/` și conectarea la un proiect Supabase live cu livrare reală de emailuri SMTP).
3. **`[PLANIFICAT]`**: Obiective de produs, comerciale, de infrastructură AI și juridice care **nu există încă în codul sursă** (0 linii de cod implementate în prezent).

---

## 3. Arhitectura Actuală vs. Arhitectura Țintă (Hybrid SaaS)

### 3.1 Nucleul Local-First Actual (`[IMPLEMENTAT]`)
- **Frontend SPA**: React `19.3.0`, TypeScript `7.0.2` (`strict: true`, `verbatimModuleSyntax: true`), Vite `8.3.4`, Tailwind CSS `4.3.3`, React Router `7.18.4`.
- **Extensie Browser**: Chrome Extension Manifest V3 (`extension/`, versiunea `0.6.0`), cu permisiuni minime (`scripting`, `storage`) și `host_permissions` restricționat la `https://elearning.unitbv.ro/*`.
- **Stocare Locală Izolată**:
  - Toate cursurile, secțiunile, activitățile, documentele descărcate, sarcinile din Study Planner și ciornele de teme sunt stocate local în browser (`localStorage` și `IndexedDB`).
  - Separare strictă între spațiul `guest` și spațiul autentificat `account:<userId>`, protejată împotriva scurgerilor asincrone la logout/schimbare cont prin gardul `AH-001` (`src/data/workspaceLifetime.ts`).
- **Autentificare**: Supabase Auth (`@supabase/supabase-js` `2.117.3`) cu flux PKCE și verificare obligatorie a cheii publice la build (`assertPublicKeyOnly`).
- **Bilingvism**: Paritate completă Română (`RO`) / Engleză (`EN`) în `src/locales/ro.json` și `src/locales/en.json` (876 chei), cu formatarea datelor în fusul orar `Europe/Bucharest`.

### 3.2 Stratul Cloud Comercial & AI (`[PLANIFICAT]`)
Pentru transformarea în platformă SaaS fără a compromite principiul de stocare locală a fișierelor de curs, arhitectura țintă adaugă un strat server-side (de ex. Supabase Edge Functions + tabele Postgres protejate prin RLS strict pentru metadate comerciale):
- **Academic AI Router (`[PLANIFICAT]`)**: Serviciu backend care evaluează dificultatea sarcinii academice și selectează modelul AI optim din punct de vedere cost/calitate.
- **Sistem de Abonamente `Free`, `Pro`, `Ultra` (`[PLANIFICAT]`)**: Controlul accesului și al cotelor lunare de credite AI.
- **Gestiunea Creditelor și a Tokenurilor (`[PLANIFICAT]`)**: Registru (ledger) server-side pentru rezervarea și decontarea tokenurilor, proiectat să mențină costul AI în plafonul propus de **40% din veniturile abonamentelor**.
- **Plăți, Facturare și Raportare (`[PLANIFICAT]`)**: Procesare plăți, facturare conformă fiscal și rapoarte pentru alocarea de **20% către universitățile partenere**.

> **Notă de Conformitate:** Păstrarea locală a fișierelor în `IndexedDB` este o măsură tehnică de reducere a riscurilor și a costurilor de stocare, însă **nu garantează de la sine conformitatea GDPR, respectarea drepturilor de autor sau existența permisiunilor universităților**. Acestea necesită analiză juridică de specialitate, contracte adecvate și acorduri instituționale (vezi `LEGAL_COMPLIANCE.md`).

---

## 4. Harta Documentelor din `docs/project-memory/`

| Fișier | Rol și Când trebuie citit de Agent |
| :--- | :--- |
| `CURRENT_STATE.md` | **Punct de intrare obligatoriu la începutul fiecărei sarcini.** Conține starea curentă, ultimul commit, statutul validării și tabelul de rutare. |
| `PROJECT_OVERVIEW.md` | Viziunea de ansamblu, distincția Local-First vs. Hybrid SaaS și structura memoriei proiectului. |
| `IMPLEMENTED.md` | Inventarul detaliat al funcțiilor implementate în cod și al celor 29 de fișiere de test. |
| `ROADMAP.md` | Planul complet pe Fazele 9–15, separat în MVP, Lansare în România și Extindere Internațională. |
| `DECISIONS.md` | Registrul deciziilor arhitecturale (ADR-001 – ADR-005) și constrângerile tehnice. |
| `KNOWN_ISSUES.md` | Limitări tehnice, funcții neverificate live și riscuri operaționale cunoscute. |
| `BUSINESS_PLAN.md` | Ipoteza de alocare 40% AI / 20% universități / 40% business, nivelurile Free/Pro/Ultra și strategia Go-To-Market. |
| `LEGAL_COMPLIANCE.md` | Analiza cerințelor și riscurilor privind GDPR, drepturile de autor, condițiile Moodle/universități, EU AI Act și fiscalitate. |
| `AI_ROUTER_PLAN.md` | Specificația tehnică provizorie pentru Academic AI Router, nivelurile de modele și gestiunea creditelor/tokenurilor. |

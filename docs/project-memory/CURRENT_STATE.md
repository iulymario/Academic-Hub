# Academic Hub — Current State (Agent Entry Point)

**Last Updated:** 2026-10-29 (`Europe/Bucharest`)  
**Git Branch:** `main`  
**Baseline Commit:** `79f43e24fdc2f1ef7ee489efc6bd86f1d7e3c6d1` (`chore: initial Academic Hub baseline with ECC configuration`)

> **Instrucțiune pentru Agenți (Gemini / Claude / Antigravity):** Citește acest fișier la începutul fiecărei sarcini. Nu încărca automat toate documentele din `docs/project-memory/`; folosește tabelul de la secțiunea 5 pentru a citi strict documentul și secțiunea relevante sarcinii curente.

---

## 1. Snapshot Tehnic Actual

- **Aplicație Web (Client-Only SPA)**: React `19.3.0`, TypeScript `7.0.2` (`strict: true`, `verbatimModuleSyntax: true`), Vite `8.3.4`, Tailwind CSS `4.3.3`, React Router `7.18.4`.
- **Extensie Browser**: Chrome Extension Manifest V3 (`extension/manifest.json`, versiunea `0.6.0`), permisiuni înghețate la `["scripting", "storage"]`, host `https://elearning.unitbv.ro/*`, CSP `connect-src 'none'`.
- **Autentificare & Izolare Date**: Supabase Auth (`@supabase/supabase-js` `2.117.3`) cu flux PKCE, gard `assertPublicKeyOnly` la build, izolare strictă între `guest` și `account:<userId>`, plus gardul de sesiune `AH-001` (`src/data/workspaceLifetime.ts`).
- **Bilingvism**: Paritate 100% `RO` / `EN` (876 linii/chei în `src/locales/ro.json` și `src/locales/en.json`), formatare în fusul orar `Europe/Bucharest`.

---

## 2. Statutul Validării și al Testelor

1. **Validare anterioară documentată pe baseline-ul `79f43e2`**:
   - **504 teste unice trecute, 0 eșuate** (29 de fișiere de test în `tests/`: 4 teste în `tests/elearning.test.mjs` + 500 de teste unice în cele 28 de fișiere Vitest).
   - **`npm run typecheck` și `npm run build` reușite** (documentate în `docs/ACADEMIC-HUB-AUDIT.md` și `docs/PHASE-8.4A.md`).
2. **Verificare în sesiunea curentă (2026-10-29)**:
   - S-a efectuat un audit complet **read-only** al codului sursă, al extensiei, al testelor și al stării Git, plus crearea memoriei permanente în `docs/project-memory/` și a pointerului în `GEMINI.md`. Nu s-au rulat teste sau build-uri în această sesiune.

---

## 3. Ce Este Implementat vs. Neverificat Live vs. Planificat

- **`[IMPLEMENTAT]` (Fazele 1 – 8.4A)**:
  - UI bilingv RO/EN, catalog cursuri, Smart Sync aditiv, Sync All secvențial, Folder Sync, descărcare documente cu verificare SHA-256 și magic bytes, stocare atomică în `IndexedDB`, cititor PDF pe `<canvas>`, export ZIP pe secțiuni, ciorne locale pentru teme, politică de predare manuală înghețată (`directSubmission: false`), Supabase Auth PKCE, izolare `guest` vs. `account:<userId>`, import selectiv din Guest și gardul de sesiune `AH-001`.
- **`[IMPLEMENTAT / NEVERIFICAT LIVE]`**:
  - Testarea E2E a extensiei încărcate în Chrome pe DOM-ul live `https://elearning.unitbv.ro/` într-o sesiune reală de student.
  - Livrarea reală a emailurilor prin conectarea la un proiect Supabase live cu SMTP configurat.
- **`[PLANIFICAT]` (Fazele 9 – 15 — 0% în cod)**:
  - Academic AI Router, abonamente `Free`/`Pro`/`Ultra`, gestiunea creditelor AI și a costurilor cu tokenurile, backend comercial, plăți/facturare/rapoarte, audit juridic formal (GDPR, copyright, condiții Moodle), parteneriate cu universități, lansarea comercială în România și extinderea internațională.

---

## 4. Prioritatea Curentă / Următorul Pas Recomandat

- **Faza activă următoare**: **Faza 9 (Validare Live MVP E2E & Audit Inițial Securitate/GDPR/Copyright)**, în pregătirea **Fazelor 10–12 (Cadrul Legal, Backend Abonamente `Free`/`Pro`/`Ultra` și Academic AI Router)**.

---

## 5. Tabel de Rutare Selectivă a Memoriei (`docs/project-memory/`)

| Dacă sarcina curentă vizează... | Citește doar... |
| :--- | :--- |
| Viziunea generală sau arhitectura Local-First vs. Hybrid SaaS | `PROJECT_OVERVIEW.md` |
| Ce există deja în cod și ce teste acoperă fiecare modul | `IMPLEMENTED.md` |
| Planificarea etapelor viitoare (Fazele 9–15), dependențe și criterii | `ROADMAP.md` |
| De ce s-a ales o soluție tehnică sau ce reguli arhitecturale există | `DECISIONS.md` |
| Bug-uri, limitări DOM/manifest sau elemente neverificate live | `KNOWN_ISSUES.md` |
| Abonamente `Free`/`Pro`/`Ultra`, alocarea 40/20/40 sau Go-To-Market | `BUSINESS_PLAN.md` |
| GDPR, drepturi de autor, termeni Moodle/universități, EU AI Act, fiscalitate | `LEGAL_COMPLIANCE.md` |
| Academic AI Router, selecția modelelor, credite și plafoane de tokenuri | `AI_ROUTER_PLAN.md` |

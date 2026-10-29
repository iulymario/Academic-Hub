# Academic Hub — Business Plan & Commercial Model

**Document Status:** `[PLANIFICAT — IPOTEZĂ DE BUSINESS & VALORI PROVIZORII]`  
**Baseline Git Commit:** `79f43e2`  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)

> **Notă Importantă:** Toate funcțiile comerciale, abonamentele, prețurile, multiplicatorii de credite și cotele procentuale din acest document sunt **planificate** (0% implementate în codul actual) și reprezintă **ipoteze de lucru și estimări provizorii**, supuse validării financiare, fiscale și de piață.

---

## 1. Poziționarea Produsului (Value Proposition)

**Academic Hub** rezolvă fragmentarea materialelor de studiu universitare printr-un spațiu de lucru rapid, bilingv (`RO`/`EN`), care combină:
1. **Organizare și Sincronizare Local-First (`[IMPLEMENTAT]`)**: Sincronizarea cursurilor și a folderelor de pe Moodle, descărcarea rapidă în lot (Batch ZIP pe secțiuni), cititor PDF integrat și planificator de termene-limită.
2. **Asistență Academică AI cu Cost Controlat (`[PLANIFICAT]`)**: **Academic AI Router** care ajută studentul să înțeleagă cursurile, să genereze sinteze, flashcard-uri, teste de autoevaluare și explicații pas cu pas, alegând automat modelul AI potrivit dificultății sarcinii.
3. **Model Etic și Parteneriat Universitar (`[PLANIFICAT]`)**: Fără predare automată a temelor (`directSubmission: false`), fără partajarea ilegală a cursurilor între studenți și cu un model de partajare a veniturilor către universitățile partenere.

---

## 2. Ipoteza de Alocare a Veniturilor (`40% / 20% / 40%`)

Modelul financiar propus de fondator împarte veniturile brute din abonamente în trei direcții principale:

| Categorie de Alocare | Procent Propus | Destinație și Reguli de Funcționare |
| :--- | :---: | :--- |
| **1. Utilizare AI & Tokenuri** | **40%** | Plafonul maxim alocat costurilor cu API-urile LLM și procesarea AI. Numărul de credite AI incluse în fiecare abonament plătit este calculat astfel încât, chiar la un consum de 100% al creditelor de către student, costul facturat de furnizorii AI să nu depășească 40% din valoarea abonamentului. |
| **2. Universități Partenere** | **20%** | Alocare destinată universităților cu care se încheie parteneriate oficiale (revenue share / fond de digitalizare / burse studențești, în funcție de cadrul legal al fiecărei instituții). |
| **3. Business / Owner** | **40%** | Alocare destinată companiei și fondatorului **înainte de alte cheltuieli operaționale și taxe**. |

### Clarificare Financiară Esențială (Nu Este Profit Net)
Împărțirea **40% AI / 20% universități / 40% business** reprezintă o **alocare propusă la nivel de venit, înainte de alte cheltuieli și taxe, și NU reprezintă profit net**.  
În modelul financiar detaliat (Faza 13) vor trebui luate în calcul și deduse:
- **Taxele fiscale aplicabile**: TVA (dacă societatea este sau devine plătitoare de TVA în România / OSS în UE), impozitul pe veniturile microîntreprinderilor sau impozitul pe profit, impozitul pe dividende și contribuțiile sociale.
- **Comisioanele de procesare a plăților**: Comisioanele Stripe / procesatorului de carduri (de regulă `1.5% – 2.9% + comision fix per tranzacție`, care au o pondere mai mare la abonamentele cu valoare mică).
- **Costurile de infrastructură și operare**: Găzduire backend/bază de date (Supabase Pro), domeniu, email tranzacțional, servicii de facturare (SmartBill/Oblio), contabilitate, consultanță juridică și marketing.

*Recomandare operațională pentru Faza 13*: Aplicarea procentelor de 40% / 20% / 40% asupra **venitului net încasat (după deducerea TVA și a comisioanelor Stripe)**, pentru a evita erodarea cotei de 40% a business-ului de către taxele indirecte și comisioanele bancare.

---

## 3. Structura Abonamentelor Planificate (`Free`, `Pro`, `Ultra`)

Toate valorile de mai jos sunt **provizorii** și vor fi calibrate în Fazele 11–13:

### 3.1 Planul `Free` (Achiziție și Organizare Locală)
- **Preț provizoriu**: `0 RON / lună`.
- **Funcționalități incluse**:
  - Sincronizare cursuri Moodle (Smart Sync, Sync All, Folder Sync).
  - Descărcare documente, stocare locală `IndexedDB`, cititor PDF și export Batch ZIP pe secțiuni.
  - Study Planner și pregătirea locală a ciornelor de teme.
  - Cotă mică de testare AI (doar modele din `Tier-Lite`, limitată strict pentru prevenirea abuzului).

### 3.2 Planul `Pro` (Studentul Activ — Planul Principal)
- **Preț provizoriu orientativ**: ex. `29 – 39 RON / lună` (sau echivalent `6 – 8 EUR / lună`, valoare provizorie).
- **Funcționalități incluse**:
  - Tot ce include `Free`.
  - Acces complet la **Academic AI Router** (`Tier-Lite` pentru sarcini rapide + `Tier-Standard` pentru rezumate de curs, sinteze, generare flashcard-uri și teste grilă + acces cotat la `Tier-Reasoning/Pro`).
  - Alocare lunară de credite AI dimensionată la maximum 40% din venitul net al abonamentului.

### 3.3 Planul `Ultra` (Sesiune de Examene / STEM Avansat / Licență & Disertație)
- **Preț provizoriu orientativ**: ex. `69 – 89 RON / lună` (sau echivalent `14 – 18 EUR / lună`, valoare provizorie).
- **Funcționalități incluse**:
  - Tot ce include `Pro`.
  - Volum extins de credite AI (proporțional cu plafonul de 40%).
  - Acces prioritar la modelele `Tier-Reasoning/Pro` pentru demonstrații matematice, econometrie, algoritmică și analiză multi-document.
  - Opțiune de achiziție pachete suplimentare de credite (*Top-Up Packs*), cu aceeași regulă de marjă (max 40% cost tokenuri).

---

## 4. Strategia de Lansare și Extindere în Etape

### Etapa 1 — Lansarea Inițială în România (Faza 14)
1. **Comunitatea Pilot (UNITBV Brașov)**: Validarea produsului cu studenții Universității Transilvania din Brașov, unde conectorul Moodle `v0.6.0` este deja adaptat.
2. **Extinderea Națională în Centrele Universitare din România**: Adaptarea și testarea pe platformele Moodle ale marilor universități din București, Cluj-Napoca, Iași, Timișoara, Craiova, Constanța, Sibiu și Oradea.
3. **Parteneriate Oficiale cu Universități**: Prezentarea ofertei instituționale (securitate local-first, integritate academică fără predare automată a temelor, plus alocarea de 20% din venituri către universitatea parteneră).

### Etapa 2 — Extinderea Internațională în Etape (Faza 15)
1. **Valul 1 — Uniunea Europeană (Universități Moodle)**: Extindere către universitățile europene care folosesc Moodle, cu localizare multilingvă și facturare în EUR prin regimul OSS.
2. **Valul 2 — Piețe Globale & Conectori Multi-LMS**: Adăugarea suportului pentru Canvas, Blackboard și Brightspace pentru piețele din UK, SUA și internațional.

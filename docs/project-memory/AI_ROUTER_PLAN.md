# Academic Hub — Academic AI Router & Token Credit System Plan

**Document Status:** `[PLANIFICAT — SPECIFICAȚIE TEHNICĂ CU VALORI PROVIZORII]`  
**Baseline Git Commit:** `79f43e2`  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)

> **Notă Importantă:** **Academic AI Router** și sistemul de credite/tokenuri sunt **100% planificate** (nu există cod implementat în prezent). Toate prețurile API, costurile pe milion de tokenuri, multiplicatorii de credite și pragurile de mai jos sunt **valori provizorii și estimative**, care vor fi calibrate pe baza tarifelor oficiale ale furnizorilor AI și a contractelor aplicabile în **Faza 12**.

---

## 1. Obiectivul Academic AI Router

Studenții au nevoi academice foarte diferite ca dificultate: de la extragerea rapidă a unor definiții dintr-un curs până la rezolvarea pas cu pas a unei probleme complexe de econometrie sau algoritmică.  
Dacă toate cererile ar fi trimise către cel mai scump model de raționament, costul cu tokenurile ar depăși rapid abonamentul lunar. Dacă toate ar fi trimise către un model mic, calitatea la materiile grele ar fi nesatisfăcătoare.

**Academic AI Router** rezolvă această problemă prin:
1. **Clasificarea automată a dificultății sarcinii** înainte de apelul principal.
2. **Selectarea modelului optim cost/performanță** din 3 niveluri (`Tier-Lite`, `Tier-Standard`, `Tier-Reasoning/Pro`).
3. **Garantarea încadrării costului AI în plafonul comercial propus de maximum 40% din veniturile abonamentului**.

---

## 2. Arhitectura pe 3 Niveluri de Modele (`[VALORI PROVIZORII]`)

| Nivel (Tier) | Exemple de Clase de Modele | Sarcini Academice Țintă | Multiplicator Provizoriu de Credite | Acces pe Abonamente |
| :--- | :--- | :--- | :---: | :--- |
| **`Tier-Lite`** (Viteză & Cost Minim) | Modele din clasa Flash-Lite / Haiku / Mini | Extragere termene-limită, traducere termeni, formatare notițe, întrebări scurte, generare flashcard-uri simple, clasificare intenție. | **`1x`** *(provizoriu)* | `Free` (cotă mică), `Pro`, `Ultra` |
| **`Tier-Standard`** (Echilibru) | Modele din clasa Flash / Sonnet Standard / GPT-4o-mini | Rezumate structurate de curs/secțiune, generare teste grilă (quiz-uri) cu explicații, compararea conceptelor din mai multe prelegeri. | **`3x – 5x`** *(provizoriu)* | `Pro`, `Ultra` |
| **`Tier-Reasoning / Pro`** (Raționament Avansat) | Modele din clasa Pro / Thinking / Reasoning | Demonstrații matematice și statistice pas cu pas, depanare algoritmi și structuri de date, analiză critică aprofundată, sinteză multi-document. | **`10x – 15x`** *(provizoriu)* | `Pro` (cotă moderată), `Ultra` (prioritar) |

---

## 3. Fluxul de Decizie al Routerului (Pipeline în 3 Pași)

```
[Cerere Student în UI + Fragment Text Local din IndexedDB]
                        │
                        ▼
  Pasul 1: Pre-filtru Determinist (0 Tokenuri, <5ms)
  - Verifică tipul acțiunii din UI (ex. "Flashcards" -> Tier-Lite, "Rezumat" -> Tier-Standard)
  - Măsoară lungimea textului și densitatea de formule LaTeX / blocuri de cod
                        │
          ┌─────────────┴─────────────┐
          │ Clar                      │ Ambiguu (Prompt liber în chat)
          ▼                           ▼
  Selectează Tier-ul         Pasul 2: Clasificator Rapid Tier-Lite (<150ms)
  direct                     - Evaluează complexitatea cognitivă pe o scară 1–5
                             - Returnează JSON strict: { tier, estimatedOutputTokens }
                                      │
          └─────────────┬─────────────┘
                        ▼
  Pasul 3: Verificare Abonament & Sold Credite (Hold & Execute)
  - Verifică dacă planul (Free/Pro/Ultra) permite Tier-ul ales (altfel face downgrade cu notificare)
  - Rezervă creditele estimate în Ledger -> Execută apelul LLM -> Decontează exact
```

---

## 4. Matematica Plafonului de 40% și Sistemul de Credite (`[VALORI PROVIZORII]`)

### 4.1 Regula de Plafonare a Costului AI
Conform ipotezei de business:
- Pentru un abonament cu încasare de referință $V$, bugetul maxim alocat costurilor API cu tokenurile este:
  $$B_{\text{AI\_max}} = 0.40 \times V$$
- Definim **1 Credit Academic AI** ca o unitate internă de calcul raportată la un cost API provizoriu de referință $c_0$ (de exemplu, provizoriu, $1\text{ Credit} \approx \$0.001$ cost efectiv de API):
  $$\text{Credite Alocate Lunar} = \left\lfloor \frac{0.40 \times V}{c_0} \right\rfloor$$

### 4.2 Formula de Calcul la Fiecare Cerere
La fiecare apel către un model $m$, costul efectiv în credite se calculează exact pe baza metadatelor de utilizare (`usageMetadata`) returnate de furnizorul LLM:

$$\text{Credite Consumate} = \left\lceil \frac{T_{\text{in}} \cdot p_{\text{in}}(m) + T_{\text{cached}} \cdot p_{\text{cache}}(m) + T_{\text{out}} \cdot p_{\text{out}}(m)}{c_0} \right\rceil$$

unde:
- $T_{\text{in}}$ = numărul de tokenuri de intrare ne-cache-uite;
- $T_{\text{cached}}$ = numărul de tokenuri citite din cache-ul de context (dacă furnizorul suportă Context Caching);
- $T_{\text{out}}$ = numărul de tokenuri generate la ieșire;
- $p_{\text{in}}(m), p_{\text{cache}}(m), p_{\text{out}}(m)$ = prețurile unitare per token ale modelului $m$ din tabelul de configurare server-side (actualizabil fără redeploy al aplicației client).

> **Avantajul acestei formule**: Indiferent ce combinație de modele `Tier-Lite`, `Tier-Standard` sau `Tier-Reasoning/Pro` folosește studentul în cursul lunii, suma totală a costurilor API generate de creditele sale nu poate depăși niciodată $B_{\text{AI\_max}} = 0.40 \times V$.

---

## 5. Protecții Tehnice, Securitate și Confidențialitate

1. **Extracție Locală a Contextului (Client-Side Chunking)**:
   - Fișierele PDF și documentele rămân în `IndexedDB` pe dispozitivul studentului.
   - Atunci când studentul pune o întrebare despre un curs, aplicația extrage **local în browser** doar textul paginilor/secțiunilor relevante și trimite către Edge Function exclusiv fragmentul de text necesar (limitat prin `MAX_CONTEXT_TOKENS` per cerere).
2. **Tranzacții Atomice `Hold -> Capture / Release` în Baza de Date**:
   - Înainte de pornirea stream-ului LLM, backend-ul blochează suma maximă estimată de credite (`input_tokens + max_output_tokens`).
   - Dacă utilizatorul nu are suficiente credite, apelul este respins înainte de a consuma tokenuri plătite.
   - La finalizarea stream-ului, se deduce doar consumul real, iar diferența rezervată este eliberată în contul utilizatorului.
3. **Integrare cu Gardul `AH-001` (`WorkspaceLifetime`)**:
   - În client, orice stream AI activ este legat la `useWorkspaceLifetime()` (`src/hooks/useWorkspaceLifetime.ts`). Dacă utilizatorul se deconectează în timpul generării unui răspuns, `AbortController` închide imediat conexiunea și previne afișarea răspunsului în alt spațiu de lucru.
4. **Condiții Privind Retenția Datelor la Furnizorii AI**:
   - Furnizorii AI **nu garantează Zero Data Retention fără verificarea contractelor și a setărilor aplicabile**.
   - Înainte de conectarea oricărui chei API în Edge Functions (Faza 12), trebuie verificate și activate explicit opțiunile contractuale de confidențialitate, dezactivarea antrenării pe datele API și politicile de retenție ale furnizorului.

# Academic Hub — Legal, Privacy (GDPR), Copyright & Institutional Compliance

**Document Status:** `[PLANIFICAT — CADRU DE ANALIZĂ & CERINȚE DE CONFORMITATE]`  
**Baseline Git Commit:** `79f43e2`  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)

> **Declinarea Răspunderii și Precizare Critică:**  
> Acest document sintetizează riscurile legale și măsurile tehnice/operaționale necesare pentru lansarea comercială a Academic Hub. **Acest document nu constituie consultanță juridică formală.**  
> **Arhitectura tehnică actuală (local-first) NU garantează de la sine conformitatea cu GDPR, legislația drepturilor de autor sau regulamentele universităților.** Înainte de lansarea comercială și de activarea funcțiilor AI sunt obligatorii: (1) un audit juridic realizat de un avocat specializat, (2) verificarea contractelor cu furnizorii terți și (3) obținerea permisiunilor instituționale acolo unde sunt necesare.

---

## 1. Drepturile de Autor (Copyright) asupra Materialelor Universitare

### 1.1 Riscul Juridic
Suporturile de curs, prezentările, sintezele, subiectele de examen și materialele încărcate pe Moodle sunt opere protejate de drepturi de autor (în România prin **Legea nr. 8/1996 privind dreptul de autor și drepturile conexe**, iar la nivel european prin **Directiva (UE) 2019/790**), aparținând cadrelor didactice și/sau universităților.

### 1.2 Măsuri Tehnice Existente (`[IMPLEMENTAT]`) vs. Cerințe Juridice (`[PLANIFICAT]`)
- **Măsură tehnică existentă**: Academic Hub stochează documentele descărcate exclusiv în browserul local al studentului (`IndexedDB`), fără a le încărca pe un server central și fără a permite partajarea lor între studenți.
- **De ce nu este suficient doar tehnic**:
  - Termenii și Condițiile (ToS) trebuie să stipuleze explicit că utilizatorul folosește aplicația doar pentru studiu individual privat asupra materialelor la care are acces legal ca student înmatriculat.
  - Pentru funcțiile **Academic AI Router (`[PLANIFICAT]`)**: Atunci când un fragment de document este trimis către un API LLM pentru rezumare sau explicare, are loc o transmitere și o procesare temporară pe servere externe. Este obligatoriu ca:
    1. Fragmentele să fie procesate strict efemer, doar pentru acel student, fără a fi stocate într-o bază de date comună.
    2. Furnizorii AI să nu utilizeze textele cursurilor pentru antrenarea modelelor lor (vezi Secțiunea 4).

---

## 2. Condițiile Legale pentru Integrarea Moodle și Permisiunile Universităților

### 2.1 Distincția între Modul Local și Parteneriatul Instituțional
1. **Modul User-Agent Local (Starea Tehnică Actuală — `[IMPLEMENTAT]`)**:
   - Extensia Chrome (`v0.6.0`) nu accesează serverele Moodle de pe o infrastructură externă, nu ocolește autentificarea, nu extrage cookie-uri și nu face scraping automatizat de fundal (`connect-src 'none'`). Ea acționează în pagina deschisă de student, la comanda manuală a acestuia.
   - *Verificare obligatorie în Faza 10 (`[PLANIFICAT]`)_*: Trebuie analizate regulamentele IT și termenii de utilizare ai `elearning.unitbv.ro` (și ai fiecărei universități vizate) pentru a verifica dacă utilizarea extensiilor de browser de către studenți este permisă sau restricționată.
2. **Modul Parteneriat Oficial cu Universitatea (`[PLANIFICAT]`)**:
   - Pentru utilizarea siglei/mărcii unei universități în comunicarea comercială, pentru integrarea prin API-uri oficiale Moodle Web Services / LTI 1.3 sau pentru derularea modelului de **20% revenue share**, este obligatorie semnarea unui **Acord de Parteneriat Instituțional** cu conducerea universității.
   - Până la semnarea unui acord oficial, aplicația trebuie să includă o declinare clară a afilierii (*„Academic Hub este un instrument independent și nu este deținut sau operat oficial de Universitatea Transilvania din Brașov”*).

---

## 3. Protecția Datelor cu Caracter Personal (GDPR — Regulamentul UE 2016/679)

### 3.1 Categorii de Date Prelucrate
- **În Cloud (Supabase Auth — `[IMPLEMENTAT]` & Billing/AI Ledger — `[PLANIFICAT]`)**: Adresa de email, identificatorul unic de cont (`userId`), metadatele de sesiune, istoricul plăților/facturilor și contorul de consum de credite AI.
- **Local în Browser (`localStorage` / `IndexedDB` — `[IMPLEMENTAT]`)**: Lista cursurilor, termenele-limită, documentele descărcate și ciornele de teme.

### 3.2 Obligații GDPR Planificate (Fazele 9–13)
- **Baza legală (Art. 6 GDPR)**: Executarea unui contract (furnizarea serviciului solicitat de student), obligație legală (pentru facturare fiscală) și consimțământ explicit acolo unde este aplicabil.
- **Acorduri de Prelucrare a Datelor (DPA — Art. 28 GDPR)**: Semnarea și arhivarea DPA-urilor cu toți împuterniciții (Supabase, Stripe, furnizorii API-urilor LLM, furnizorul de facturare/email) și găzduirea datelor în regiuni din Spațiul Economic European (SEE / UE).
- **Drepturile persoanelor vizate (Art. 15–20 GDPR)**: Implementarea unei funcții complete de ștergere a contului în `/settings` care șterge atât contul și datele comerciale din Supabase, cât și spațiul de lucru local (`localStorage` și bazele `IndexedDB` ale acelui `userId`).

---

## 4. Furnizorii AI, Retenția Datelor și Conformitatea cu EU AI Act

### 4.1 Verificarea Retenției Datelor la Furnizorii AI (`[PLANIFICAT]`)
- **Regulă strictă**: **Nu se poate afirma că furnizorii AI (Google Gemini, Anthropic Claude, OpenAI etc.) garantează Zero Data Retention (ZDR) în mod automat.**
- În multe cazuri, nivelurile gratuite de API sau setările implicite permit furnizorului să păstreze logurile timp de 30–55 de zile pentru detectarea abuzurilor sau chiar să le utilizeze dacă nu este activat un plan comercial Paid/Enterprise cu clauze specifice.
- **Criteriu obligatoriu înainte de Faza 12**:
  1. Verificarea termenilor comerciali (API Terms of Service & Data Processing Addendum) pentru fiecare furnizor AI utilizat în **Academic AI Router**.
  2. Configurarea explicită a proiectelor API pe niveluri comerciale (Paid Tier) unde antrenarea pe datele clienților este dezactivată contractual, și solicitarea/activarea opțiunilor de *Zero Data Retention* acolo unde sunt disponibile și necesare.
  3. Informarea exactă a utilizatorului în Politica de Confidențialitate cu privire la durata de retenție a logurilor de securitate la furnizorii AI conform contractelor semnate.

### 4.2 EU AI Act și Integritatea Academică
- Respectarea obligațiilor de transparență (Art. 50 din Regulamentul UE 2024/1689 — EU AI Act): toate răspunsurile generate prin Academic AI Router vor fi marcate vizibil ca fiind generate de inteligența artificială.
- Păstrarea interdicției de predare automată a temelor (`directSubmission: false`) și poziționarea asistentului AI ca tutore explicativ, nu ca instrument de fraudă academică.

---

## 5. Protecția Consumatorilor și Fiscalitate (România & Internacional)

- **OUG nr. 34/2014 (Drepturile consumatorilor în contractele la distanță)**:
  - Afișarea transparentă a prețurilor totale (cu toate taxele incluse) pentru planurile `Pro` și `Ultra`.
  - Mecanism clar de anulare a abonamentului din contul utilizatorului.
  - Obținerea consimțământului expres al utilizatorului la achiziție pentru începerea furnizării imediate a creditelor AI digitale și confirmarea luării la cunoștință privind pierderea/ajustarea dreptului de retragere de 14 zile pentru serviciile digitale deja consumate (Art. 16 lit. m din OUG 34/2014).
- **Conformitate Fiscală**:
  - Înregistrarea juridică a entității comerciale (SRL în România), integrarea facturării electronice (RO e-Factura ANAF conform regulilor B2B/B2C în vigoare) și, la momentul extinderii în UE (Faza 15), utilizarea sistemului TVA One Stop Shop (OSS).

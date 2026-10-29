---
name: bilingual-i18n-check
description: >-
  Ensures Romanian and English translation parity, pluralization, and locale-aware date/number formatting across the web app and Chrome extension. Use this skill whenever adding or modifying UI text, validation messages, or extension strings.
---

# Bilingual (RO / EN) Localization Checklist

Follow these steps whenever modifying user-visible labels, statuses, or error messages.

## 1. Web App Catalogs (`src/locales/ro.json` & `src/locales/en.json`)
1. Add or update identical nested key paths in both `src/locales/ro.json` and `src/locales/en.json`.
2. Keep Romanian (`ro`) with proper diacritics (`ă`, `â`, `î`, `ș`, `ț`) as the fallback language (`src/i18n/index.ts`).
3. For dynamic counts, provide required i18next plural suffixes (`_one`, `_few`, `_other` for Romanian; `_one`, `_other` for English).
4. Store message keys or status enums in React state—never store already-translated strings—so active alerts and banners update immediately when the user switches language via `LanguageSelector.tsx`.

## 2. Extension Localization (`extension/*-strings.js`)
When updating extension UI or diagnostic messages, maintain matching `ro` and `en` entries in:
- `extension/popup.js`
- `extension/document-strings.js`
- `extension/batch-strings.js`
- `extension/sync-all-strings.js`

## 3. Academic Content & Locale Formatting (`src/i18n/useLocale.ts`, `src/i18n/content.ts`)
- **Preserve Original Academic Titles**: Never translate imported course names, professor names, section headers, or uploaded filenames.
- **Dates & Numbers**: Format dates and numbers through `useLocale()` (`ro-RO` vs `en-GB`), keeping academic sync/import timestamps anchored to the `Europe/Bucharest` time zone.
- **ZIP Section Folders**: Keep canonical Romanian folder names inside generated ZIP archives (`src/documents/createZip.ts`) regardless of active UI language so archive structure stays deterministic.

## 4. Verification
After editing translation catalogs or localized components, run:
```powershell
npm.cmd run test:i18n
```

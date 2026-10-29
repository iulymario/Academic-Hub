# Phase 7 ? Login and registration UI

## Implemented

Public `/login`, `/register` and `/forgot-password` routes share a responsive split-screen library/glass layout. Desktop keeps the photograph alongside the form; mobile uses a compact 150px branded visual header. The existing dashboard remains the initial route and is not gated behind authentication. Sidebar account access, branding, toolbar and a prominent demo button provide navigation without creating a guest session or changing the student profile.

Forms provide required-field, email, name-length, password-length (8?128 characters) and confirmation checks, inline accessible errors, first-error focus, independent password visibility controls and appropriate autocomplete attributes. These are application UI checks, not a future backend password policy. Valid input produces an explicit local-validation notice, not authentication success. Validation is synchronous, so there is no artificial network/loading animation. Remember me is visibly disabled and labelled as unavailable until Phase 8. Password-reset guidance sends no email. There is no consent checkbox because this project does not currently have linked legal terms/privacy documents.

RO/EN selectors reuse the existing i18next preference and preserve it across routes/reloads. New styles use existing theme tokens with dark-teal fallbacks, scoped selectors, keyboard focus outlines and reduced-motion support. No dependencies, extension files, download/storage services, course schemas or assignment drafts were changed.

## Changed files

- `src/auth/validation.ts`: pure, separately testable form validation.
- `src/components/auth/AuthLayout.tsx`, `AuthForm.tsx`, `PasswordField.tsx`, `auth.css`: reusable presentation, form controller and accessible fields.
- `src/pages/Login.tsx`: redesigned login; no demo profile mutation.
- `src/pages/Register.tsx`, `ForgotPassword.tsx`: new public pages.
- `src/App.tsx`, `src/components/layout/Sidebar.tsx`: routes and account navigation.
- `src/locales/ro.json`, `en.json`: all new interface/error strings.
- `public/images/library-david-iliff.jpg`, `ATTRIBUTION.md`: locally bundled licensed photo and attribution.
- `tests/auth.test.tsx`, `package.json`: 16 authentication UI/validation/preservation tests and `test:auth` command.
- `README.md`, `docs/AUTH-UI.md`, `docs/auth-login-preview.jpg`: documentation and desktop visual evidence.

The image is David Iliff's Long Room photograph, licensed CC BY-SA 4.0 on its current [Wikimedia Commons file page](https://commons.wikimedia.org/wiki/File:Long_Room_Interior,_Trinity_College_Dublin,_Ireland_-_Diliff.jpg). It depicts Trinity College Dublin, not UNITBV. See the bundled attribution for source, licence and presentation adaptations. It is served locally, with no stock-image hotlink or external image request.

## Limitations and Phase 8 boundary

No Supabase client, backend, authenticated session, account creation, password reset or email verification is implemented. Credentials remain only in component memory and are not logged, transmitted or stored by Academic Hub. Navigation unmounts the form and discards its fields. Browser password managers can independently offer autofill/save according to browser settings; that is not application persistence. The disabled remember option makes no persistence claim.

The form controller and pure validation are separate from the layout and password field, allowing Phase 8 to attach a real authentication adapter. No placeholder endpoint or fake auth state exists. Existing localStorage preferences and IndexedDB file/draft stores remain unchanged.

## Browser test steps

1. In Windows PowerShell at the project root, run `npm.cmd run dev`. Open the printed URL followed by `/login` (normally `http://localhost:5173/login`). The dashboard remains available at `/`.
2. Use the sidebar account link to reach Login. Submit empty fields: inline errors appear and email receives focus. Try malformed email and a password shorter than eight characters.
3. Enter synthetic test values such as `student@example.com` and `UI-only-123!`. Toggle password visibility with keyboard/Enter. Submit: only a local-validation/Phase 8 notice appears; no account/session is created and no redirect occurs.
4. Open Register. Check required full name, email and passwords; mismatched confirmation must show an error. Matching valid values show the same honest UI-only notice.
5. Switch RO/EN. Labels, descriptions and errors update immediately. Navigate between routes and reload: language remains selected.
6. Open Forgot password. Confirm the page clearly says reset is unavailable and no email is sent. Return to Login.
7. Choose Continue in demo mode. Verify the existing profile, favorites, imported courses, downloaded files/viewer, ZIP actions and assignment drafts still exist. No credentials should appear in application localStorage or IndexedDB.
8. Check desktop and 390px mobile widths, keyboard Tab focus, labels, visibility controls and scrolling. At short viewport heights the form scrolls naturally; it is not clipped inside a fixed-height panel.

## Validation

- TypeScript: `npm.cmd run typecheck`.
- Authentication checks: `npm.cmd run test:auth` ? 16 tests.
- All Vitest suites: `npm.cmd exec vitest run -- --exclude tests/elearning.test.mjs --environment jsdom --maxWorkers 2` ? 403 tests across 23 suites. The excluded file uses Node's own test runner, not Vitest.
- Node checks: `npm.cmd test` ? 4 tests.
- Production: `npm.cmd run build`.

Automated checks cover routes, validation, visibility, autocomplete, inactive persistence, language selection, no credential network/storage writes, and preservation of existing profile/preferences/document bytes/assignment drafts through demo entry. Browser visual checks covered English desktop login and Romanian mobile registration; the 390px viewport had no horizontal overflow. Real authentication cannot be tested in this UI-only phase.

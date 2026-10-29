# Phase 8 ? Supabase authentication

**Phase 8.2 update:** The account-only empty workspace and disabled Remember Me described below are superseded by [isolated local account workspaces and optional Guest copying](WORKSPACE-IMPORT.md). No automatic migration/cloud synchronization was added.

## Implemented

`@supabase/supabase-js` 2.117.3 supplies real email/password sign-up and sign-in, local-browser logout, confirmation redirects, reset-email requests and authenticated password updates. The existing library photograph, responsive glass layout and RO/EN controls are retained. Forms display translated errors, pending/disabled states and explicit verification guidance; a successful response is never fabricated. The reset request message deliberately does not reveal whether an account exists or claim delivery.

`AuthProvider` restores the SDK session, subscribes to auth events and unsubscribes on unmount. PKCE and automatic token refresh/persistence are enabled. The service checks SDK initialization errors before looking up a stored session, so an old session cannot mask a failed initial confirmation/recovery exchange. Update Password requires an actual `PASSWORD_RECOVERY` event and a session; simply visiting that route while signed in does not enable it. Successful `updateUser` responses are required before displaying confirmation. Recovery authorization is deliberately memory-only: refreshing the password-update page before completion requires a new recovery link.

Network requests have a 15-second per-attempt timeout; SDK retry behavior still applies. Raw server errors, passwords, token values and configuration keys are not printed in UI/logs. This is frontend route protection, not authorization for any future database: account storage would require separately designed RLS policies and data isolation. No database tables, Storage buckets, migration or cloud upload of university materials were added.

## Public configuration

The existing `.env.local` was inspected without exposing values and was not modified. `.gitignore` already excludes `.env*` except `.env.example`, so it required no change. This folder currently has no Git repository, so tracked-file status could not be checked; do not add real environment files when initializing Git.

For a new installation, copy `.env.example` to `.env.local` and replace the placeholders with the project's **Project URL** and **publishable key** from Supabase Dashboard ? Connect / Project Settings ? API Keys:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_WITH_PUBLIC_KEY
```

An existing public legacy JWT can instead be supplied as `VITE_SUPABASE_ANON_KEY`; publishable configuration takes priority. Frontend configuration is public in a Vite build. Never use `service_role`, `sb_secret_?`, database passwords or SMTP credentials in any `VITE_` variable. The runtime rejects missing/malformed/unsafe values, leaving demo entry available. Vite's startup/build guard also rejects privileged keys in either supported key variable before they can be bundled. Only the three intended config variables are referenced by the client.

Restart Vite after changing environment files. No Supabase service-role key is needed for this phase.

## Exact Supabase dashboard setup for port 5173

1. Authentication ? Sign In / Providers ? Email: enable email/password sign-in and leave **Confirm email enabled**. Allow new signups if registration is intended. Do not disable email confirmation to make tests pass. Set a suitable password policy; the registration UI requires 8?128 characters, while the configured server policy remains authoritative.
2. Authentication ? URL Configuration: set **Site URL** to `http://localhost:5173` during local development. Add these exact **Redirect URLs**:
   - `http://localhost:5173/auth/callback`
   - `http://localhost:5173/update-password`
   - If using the alternate local host, also add `http://127.0.0.1:5173/auth/callback` and `http://127.0.0.1:5173/update-password`.
3. Authentication ? Email Templates: keep the supported confirmation/recovery `{{ .ConfirmationURL }}` links. If you previously customized templates, ensure they honor the requested redirect rather than hardcoding a different site. No custom token-forwarding endpoint is used here.
4. Authentication ? SMTP Settings: for testing beyond Supabase's restricted built-in delivery, configure your own approved SMTP sender in the dashboard. SMTP credentials stay in Supabase, never in Vite. Built-in email delivery has recipient restrictions/rate limits; see the official SMTP guide below. A successful reset API response does not prove an email arrived.
5. Run `npm.cmd run dev -- --port 5173 --strictPort` and use the same hostname throughout. PKCE confirmation/recovery must complete in the browser profile/device that initiated the request. Email applications opening another browser or a private window will not have its verifier. Request a fresh link in the intended browser instead of bypassing the flow.
6. Production requires your real HTTPS Site URL, exact HTTPS callback/recovery entries and SPA fallback to `index.html`. Remove development redirects when no longer needed. Dashboard settings were not changed by this implementation.

## Local-data boundary (intentional)

Existing courses, cached resources, downloaded bytes, ZIP inputs, favorites, guest profile/settings and assignment drafts remain in their existing browser stores. Nothing was deleted, renamed, migrated or uploaded. In-memory planner edits are retained when navigating to Login and back during the same app session, as before; this phase does not add planner cloud persistence.

- Signed-out `/` continues to open the existing guest dashboard. It is visibly labelled a **shared local guest workspace**, not an account workspace.
- Signing in opens protected `/account`. `/settings` shows the signed-in account's server-provided name/email and logout action; it does not load or edit the guest profile. Guest Settings retains its original editable local profile and now provides account navigation and an explicit local-data notice.
- While signed in, course/dashboard/extension-import routes redirect to the account boundary. Local course/document/draft providers are not mounted, and no guest IndexedDB/profile records are read by account screens. Different accounts cannot silently inherit guest records.
- To access existing local courses, choose **Open the local guest workspace**, read its shared-browser warning and explicitly **Log out and enter guest workspace**. A failed logout keeps that boundary closed. Session-restoration failures also require explicit guest entry rather than silently opening local records.
- This guest workspace remains shared by everyone with access to the same browser profile. It is not encrypted per account and is not protected by Supabase login. Use separate OS/browser profiles on shared devices. Auth sessions themselves are persisted by Supabase in its own browser storage until local logout; Remember me is disabled and explains that there is no additional persistence choice.

This is the clear guest-data boundary allowed for this phase, not per-account local course storage. Signed-in account courses/cloud storage are intentionally absent. UNITBV sync, documents/viewer, ZIPs and assignment preparation continue in the explicit guest workspace, with the extension and existing stores unchanged. Academic Hub credentials are sent only to the configured Supabase Auth project; UNITBV credentials/cookies/tokens are not involved.

## Manual test (use an email/account you control)

1. Start on `http://localhost:5173/login`. Test empty/invalid fields and RO/EN. Register with your own test email/name/password; wait for the response. Verify that the confirmation-required notice appears and no guest data is adopted.
2. Open the confirmation email in the same browser profile. Confirm it reaches `/auth/callback` and then `/account`. If it is expired/used or the verifier is unavailable, expect an error instead of success. Do not share email links, callback codes or tokens.
3. Log out. Try the wrong password and an unconfirmed test account. Expect the corresponding translated errors. Log in correctly; verify account name/email and reload `/account` to test session restoration. Visit `/settings` to check account display/logout.
4. Visit `/courses` while signed in: it should remain outside guest data and return to the account screen. Choose the explicit guest entry and confirm logout; verify your existing courses, favorites, files, PDF viewer, ZIP actions, planner edits and assignment drafts remain available. Repeat sign-in with a different test account: guest records must not appear as its account data.
5. Log out and open Forgot password. Request a reset for your own test account. Confirm the accepted-request message makes no delivery/existence claim. Open the received link in the initiating browser, enter matching valid passwords and submit. Only a successful Supabase update should show completion. Return to account, log out and sign in with the new password.
6. Visit `/update-password` directly without a recovery event, reuse an expired link, open a link in another browser or refresh before completing the recovery form. Expect new-link guidance, not an enabled password update. Request a fresh link in the same browser when needed.
7. Test network failure/offline mode and rapid repeat clicks. Errors should stay visible and pending buttons should prevent duplicate requests. Reconnect before retrying. Failed requests must not display success or delete local data.
8. In a separate development setup, omit the public config and restart Vite. Login/register/reset must show configuration guidance; demo remains usable. Never test a real privileged key in the browser. The build guard is covered with synthetic secrets in automated tests.

Do not paste passwords or reset links into support messages. Real emails, sessions and password changes were not created as part of automated/browser testing here.

## Changed files

- `src/auth/config.ts`, `client.ts`: public-only configuration validation, build guard support and Supabase initialization.
- `src/auth/service.ts`, `AuthContext.tsx`, `AuthRoutes.tsx`: typed auth operations, restored/listened session state, protected account/guest boundary, callback and recovery screens.
- `src/components/auth/AuthForm.tsx`, `AuthLayout.tsx`, `auth.css`: real async form handlers, guest navigation, status/error styling and persistence guidance.
- `src/pages/ForgotPassword.tsx`: real reset request UI.
- `src/App.tsx`: routing/auth provider and guest-only local providers; retains planner state through auth navigation.
- `src/pages/Settings.tsx`, `src/components/layout/AppLayout.tsx`: account access and shared local-data notices; signed-in Settings is routed to the account panel.
- `src/locales/ro.json`, `en.json`, `src/vite-env.d.ts`: translations and environment typing.
- `.env.example`, `vite.config.ts`, `package.json`, `package-lock.json`: public placeholders, privileged-key guard, SDK dependency and auth test command.
- `tests/auth.test.tsx`, `tests/supabaseAuth.test.tsx`: updated missing-config expectations and new SDK/session/recovery/boundary regression tests.
- `README.md`, `docs/SUPABASE-AUTH.md`, `docs/supabase-reset-preview.jpg`: setup/testing guide and visual evidence.

No extension files, IndexedDB implementations, ZIP services, assignment storage or downloaded course data were changed. Extension version stays 0.6.0.

## Checks and actual verification

- `npm.cmd run typecheck`: passed.
- `npm.cmd exec vitest run -- --exclude tests/elearning.test.mjs --environment jsdom --maxWorkers 2`: **424 tests passed across 24 suites**, including 37 authentication tests.
- `npm.cmd test`: 4 Node tests passed.
- `npm.cmd run test:auth`: authentication UI, configuration, typed SDK calls, registration/verification, login/logout, session restoration/listener cleanup, pending duplicate prevention, error paths, password reset/update, expired callback initialization, guest/account isolation and planner preservation.
- `node --check` on all 22 extension JavaScript files: passed, unchanged extension.
- `npm.cmd run build`: passed. Vite reports a non-fatal main-chunk size advisory after adding the Auth SDK; no TypeScript/build errors remain.
- Read-only live `/auth/v1/settings` request using existing public configuration: reachable; email enabled, signup not disabled, email auto-confirmation false. No password, account creation, email request or settings write occurred.
- Browser checks: existing RO login and EN reset screens, language switching, protected recovery behavior and guest entry. No private credentials were entered.

The configured project's exact redirect allowlist, SMTP setup and end-to-end registration/verification/login/recovery were not inspected with administrator access or live-tested. Configure/check the dashboard entries and run the controlled manual flow above before claiming production readiness. Missing SMTP/redirect setup requires your dashboard configuration, not invented credentials or disabled verification.

## Official references

Implementation and setup follow [Supabase password-based authentication](https://supabase.com/docs/guides/auth/passwords), [PKCE flow and same-browser limitations](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls), [public versus privileged API keys](https://supabase.com/docs/guides/getting-started/api-keys), and [SMTP delivery restrictions](https://supabase.com/docs/guides/auth/auth-smtp).

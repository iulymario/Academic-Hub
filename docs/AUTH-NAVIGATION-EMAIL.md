# Phase 8.1 — Authentication navigation, callbacks and branded email

**Phase 8.2 update:** The account-only empty workspace and disabled Remember Me described below are superseded by [isolated local account workspaces and optional Guest copying](WORKSPACE-IMPORT.md). No automatic migration/cloud synchronization was added.

## What changed and why

The Phase 8 routing intentionally redirected every authenticated screen to `/account` to protect the shared guest stores. That rule caused the reported account-page detour. Successful login now enters `/dashboard` directly, using the existing application sidebar/header and Dashboard component. Restored sessions at `/` show the same signed-in dashboard. `/account` is now a compatibility alias for `/settings`. Account Settings and local-browser Logout are available in the header profile menu and Settings, with keyboard focus and Escape support.

Registration with no returned session shows a dedicated Check your inbox card; it does not claim authentication. If Supabase actually returns a session, the flow enters the dashboard. Existing server email-confirmation settings are not changed. A confirmed callback shows an explicit Go to Dashboard button instead of an automatic account redirect.

## Data preservation and limits

The signed-in dashboard is an account view inside the existing main layout. It does not load guest courses, downloaded files, favorites, planner notes or assignment drafts and does not show mock guest study metrics as account activity. Per-account course storage/cloud synchronization remains outside this phase. Account course/planner/e-Learning pages explain this boundary and link to explicit guest entry. They do not silently assign guest records to an account.

Existing UNITBV courses, extension import/downloads, ZIPs, preview, local assignment drafts, favorites and guest settings remain available unchanged through **Continue in demo mode**. A signed-in student explicitly confirms local logout before entering that shared local workspace. No localStorage or IndexedDB store was cleared, renamed or migrated. The in-memory guest planner is retained across auth navigation as before. Different signed-in accounts cannot inherit guest records automatically. Auth sessions remain managed by the existing SDK storage; no keys or environment values were modified.

## Callback mechanism and states

- `emailRedirectTo` remains a fixed `/auth/callback` on the origin where registration starts. Password reset remains separate at `/update-password`.
- The existing Supabase client performs the documented PKCE code exchange exactly once during initialization. The callback component does not exchange the same code again.
- Only a safe intent descriptor (verification/recovery/error/invalid) is captured before the SDK removes the code. It does not retain the code, token, raw URL or private error description.
- Callback UI remains visible while session initialization and verification are pending. An early auth event cannot bypass the initial SDK result.
- Success requires a valid verification callback, a session, and a fresh Supabase `getUser()` response whose user ID matches that session and whose email is confirmed. Visiting `/auth/callback` with an unrelated existing session does not produce a success page.
- Invalid/incomplete, unsupported and expired callbacks have distinct translated messages. Network failure during server user validation offers a safe retry of that read; it does not re-consume the code. Initial SDK exchange failures remain visible and require a fresh link/sign-in as appropriate.
- Recovery events go only to the password-update screen. They are never presented as email confirmation success.
- Arbitrary `next`/external return URLs are ignored. No passwords, auth codes or session secrets are rendered or logged. The HTML entry point now uses `no-referrer` to keep callback URL parameters out of outgoing referrers.

The installed flow uses PKCE `?code=…` callbacks. Custom `token_hash` links and implicit token fragments are not supported by this new confirmation page; use the supplied `{{ .ConfirmationURL }}` template rather than constructing links yourself. Password-reset behavior remains separate and unchanged.

## Exact Supabase URL Configuration: local desktop development

No dashboard settings were read with administrative access or changed. Public frontend keys do not grant access to the redirect allowlist or email templates. Verify these yourself in **Supabase Dashboard → Authentication → URL Configuration**:

| Setting | Value |
| --- | --- |
| Site URL | `http://localhost:5173` |
| Redirect URL | `http://localhost:5173/auth/callback` |
| Redirect URL | `http://localhost:5173/update-password` |
| Optional alternate-host redirect | `http://127.0.0.1:5173/auth/callback` |
| Optional alternate-host redirect | `http://127.0.0.1:5173/update-password` |

Keep **Authentication → Sign In / Providers → Email → Confirm email enabled**. Start Vite on the exact port with `npm.cmd run dev -- --port 5173 --strictPort`. Register at localhost and open the confirmation email in the same desktop browser profile. Do not switch localhost/127.0.0.1 between starting and completing the flow: they have different browser storage.

A redirect not present in the allowlist can fall back to the configured Site URL, which may still be localhost. Changing only an HTML email's appearance cannot correct a wrong Site URL or redirect allowlist.

## Why the iPhone link failed; recommended HTTPS test

`localhost` is the device opening the link. On an iPhone in Opera GX, `http://localhost:5173` means a server on the iPhone, not your Windows desktop. The app cannot fix an unreachable origin with callback JavaScript because that JavaScript never loads. A confirmation may already have been processed by Supabase before the final localhost navigation failed; try normal sign-in on the desktop if the address is already confirmed rather than repeatedly reusing the one-time link.

An HTTPS site reachable from the phone is the recommended mobile workflow. **Nothing has been deployed or configured automatically.** For a deployment you authorize separately:

1. Build with your public Supabase URL/publishable key using `npm.cmd run build`. Configure the chosen static host's SPA fallback to `index.html`, including `/auth/callback` and `/update-password`.
2. After you have a real HTTPS URL, set Site URL to that exact origin, e.g. `https://YOUR_DEPLOYED_DOMAIN` (placeholder, not an existing deployment). Add exact redirects `https://YOUR_DEPLOYED_DOMAIN/auth/callback` and `https://YOUR_DEPLOYED_DOMAIN/update-password`. Keep the exact localhost redirect entries only while you still need desktop development.
3. Open the deployed site in **Opera GX on the iPhone**, register there, then open/paste the confirmation email link into **that same Opera GX profile**. This tests mobile reachability and PKCE without requiring a desktop verifier on the phone.
4. Keep email-app tracking/link rewriting disabled where it interferes with verification. Opening the message in Safari or a private tab can lose the Opera GX verifier; request/start a fresh flow in the intended profile.
5. Verify the callback success page and its Go to Dashboard action, then test logout, normal login, refresh and password reset on the same HTTPS origin.

Deploying fixes reachability, not PKCE's same-browser requirement. Registering on the desktop and completing its PKCE link on a different iPhone browser is not promised to work. A cross-device verification design would require a separately designed supported flow; it is not implemented by silently weakening the current auth settings.

## Activate the branded email yourself

Prepared files:

- `docs/email-templates/confirm-signup.ro.html` — Romanian HTML body.
- `docs/email-templates/confirm-signup.en.html` — English HTML body.
- Matching `.txt` files — plain-text wording/fallback references.

In **Supabase Dashboard → Authentication → Email Templates → Confirm signup** (also labelled **Confirm sign up**):

1. Choose one language. Set Subject to `Confirmă adresa de email | Academic Hub` or `Confirm your email address | Academic Hub`.
2. Paste the entire corresponding HTML file into the email **Body / Source** editor and save. Use the source editor rather than pasting literal markup into a rich-text preview.
3. Keep `{{ .ConfirmationURL }}` intact in both the button and fallback link. Supabase replaces it with the verification URL using the requested redirect and its configured allowlist. Do not replace it with localhost, a token hash or a manually assembled link.
4. Preview and send a new controlled registration email to an address you own and are permitted to test. Old already-sent emails will not change. Verify rendering and the actual destination before considering the template activated.

The layouts use inline styles, accessible headings, presentation tables, system fonts and a prominent emerald button. There is a visible copy/paste URL fallback and independent plain-text wording. No JavaScript, forms, external images, trackers, invented legal documents or hardcoded deployment URLs are included. The `.txt` files are not an additional invented Dashboard setting: if your delivery system generates plaintext automatically, the visible HTML fallback still works; use these files where your actual mail transport supports a separate text part.

Templates are **prepared, not activated or delivered/tested through Supabase**. RO/EN selection in the website does not automatically switch the dashboard's email template; choose a template in the dashboard. Automatic localized transactional delivery would require a separate supported mail configuration.

### Sender branding limits

Changing HTML/subject does not change the default Supabase sender address or its delivery policy. Supabase's built-in SMTP is restricted to permitted project-team addresses and has tight rate limits/best-effort delivery. For real users and a branded From name/address, configure an approved custom SMTP provider in **Authentication → SMTP Settings**, using a sender/domain you control and the provider's verification requirements. Do not place SMTP passwords or a service-role key in Vite. No SMTP, sender, rate-limit, verification or deployment settings were changed here.

## Exact manual verification

1. Desktop login: on `http://localhost:5173/login`, use your own confirmed test account. Expect `/dashboard` immediately, with the existing sidebar/header and your name; no intermediate `/account` page. Refresh and check the same destination.
2. Open the profile menu using mouse or keyboard. Check Account Settings, Escape/focus restoration, Settings navigation and Logout. Settings must stay in the main application layout. A failed logout must show an error and retain the account boundary.
3. Register a new controlled test email with confirmation enabled. Expect the dedicated inbox screen, no password fields retained on screen and no dashboard/session success claim. Open the email in the initiating desktop browser/profile.
4. A valid callback first shows checking status, then confirmed status only after server verification. It stays on the success page until Go to Dashboard is pressed. Check RO/EN labels.
5. Test `/auth/callback` without parameters: it must show invalid/incomplete, even if a normal session exists. Test a genuinely expired/used email link: no success button. Never paste real email links/codes into support logs or documentation.
6. Test offline/network interruption while validating: expect a network state, and retry only when connectivity returns. Do not simulate success by editing session storage.
7. Test Forgot password separately. Its email must return to `/update-password`; it must not show email-confirmation success or change a password without your explicit action.
8. Explicitly enter demo/guest mode and verify existing UNITBV courses, local PDFs/viewer, downloads/ZIPs, favorites and assignment drafts remain intact. Signed-in dashboard routes must not display guest-private records as account data.
9. For iPhone Opera GX, follow the HTTPS procedure above after separately approving deployment and configuring real URLs. Browser responsive preview is not evidence of real iPhone delivery/authentication.
10. Paste and test the chosen email template yourself. Check Gmail/Outlook/Apple Mail as relevant; static browser HTML preview does not guarantee identical email-client rendering.

## Files created or modified

- `src/auth/callback.ts`, `ConfirmationCallback.tsx`: safe callback intent and verified loading/success/error UX.
- `src/auth/AccountWorkspace.tsx`, `AccountControls.tsx`: main-layout settings, account data boundary and shared logout control.
- `src/auth/AuthRoutes.tsx`, `AuthContext.tsx`, `service.ts`, `client.ts`: direct dashboard routing, initialization gate, server identity validation and pre-exchange intent capture.
- `src/App.tsx`: callback rendering while auth initializes; guest providers remain isolated.
- `src/components/auth/AuthForm.tsx`, `auth.css`: confirmation-required card, new navigation and feedback/menu styling.
- `src/components/layout/Header.tsx`, `Sidebar.tsx`, `AppLayout.tsx`: profile menu, account settings/logout, signed-in labels and separate guest entry.
- `src/pages/Dashboard.tsx`: signed-in dashboard variant without guest metrics or guest-store reads; original guest dashboard remains intact.
- `src/locales/ro.json`, `en.json`: all new interface messages.
- `index.html`: no-referrer policy for callback URL privacy.
- `tests/supabaseAuth.test.tsx`, `tests/authNavigation.test.tsx`, `package.json`: updated navigation assertions and callback/email/menu regression tests.
- `docs/email-templates/confirm-signup.{ro,en}.{html,txt}`: branded email bodies and text fallbacks.
- `README.md`, `docs/SUPABASE-AUTH.md`, this guide, `docs/auth-callback-preview.jpg`, `docs/confirmation-email-preview.jpg`: setup, limits and browser evidence.

No extension files, local file stores, course schemas, ZIP services, Supabase environment values or sensitive project settings changed. The extension remains version 0.6.0.

## Validation and remaining live checks

Automated tests cover direct login/dashboard navigation, restored sessions, real-session registration, confirmation-required UI, callback loading, server-verified success, mismatched/unconfirmed users, missing/malformed/expired links, network retries, early auth-event initialization races, recovery separation, safe diagnostics, RO/EN, profile menu focus/Escape, guest-record isolation and template safety.

Run:

```powershell
npm.cmd run typecheck
npm.cmd run test:auth
npm.cmd exec vitest run -- --exclude tests/elearning.test.mjs --environment jsdom --maxWorkers 2
npm.cmd test
npm.cmd run build
```

**445 Vitest tests across 25 suites passed**, including 58 authentication/navigation tests. **4 Node tests passed**. TypeScript and production build pass; Vite retains the existing non-fatal main bundle size advisory. Browser checks verified the Romanian incomplete-link screen and the Romanian email template at desktop and 390px width, with no horizontal overflow. Local HTML preview still contains the unevaluated Supabase placeholder; its button was not clicked as if it were a real confirmation link.

Live confirmation success, actual email delivery/sender branding, the current dashboard allowlist and a real iPhone HTTPS flow still require your controlled testing/configuration. No real account was registered, password changed, email sent, project setting changed or site deployed during this phase.

## Official references

- [Supabase email template variables and dashboard editing](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Supabase PKCE flow and same-browser/device limitation](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
- [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls)
- [Server-backed getUser validation](https://supabase.com/docs/reference/javascript/auth-getuser)
- [Default sender restrictions and custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

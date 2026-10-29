import { selectOption } from './selectHelper'
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { AuthProvider } from '../src/auth/AuthContext'
import type { AuthService } from '../src/auth/service'
import { inspectCallback } from '../src/auth/callback'
import { AppContent } from '../src/App'
import i18n, { i18nReady } from '../src/i18n'

const user = { id: 'verified-user', aud: 'authenticated', email: 'student@example.com', email_confirmed_at: '2026-10-14T00:00:00Z', created_at: '', app_metadata: {}, user_metadata: { full_name: 'Verified Student' } }
const session: Session = { access_token: 'synthetic-access', refresh_token: 'synthetic-refresh', expires_in: 3600, token_type: 'bearer', user }
function fake() {
  let listener: (event: AuthChangeEvent, next: Session | null) => void = () => {}
  const api = {
    getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
    getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    subscribe: vi.fn((fn: typeof listener) => { listener = fn; return { unsubscribe: vi.fn() } }), logout: vi.fn(), login: vi.fn(), register: vi.fn(), reset: vi.fn(), updatePassword: vi.fn(),
  }
  return { api, service: api as unknown as AuthService, emit: (event: AuthChangeEvent, next: Session | null) => listener(event, next) }
}
const mount = (path: string, service: AuthService | null) => render(<MemoryRouter initialEntries={[path]}><AuthProvider service={service}><AppContent /></AuthProvider></MemoryRouter>)
beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('shows callback loading, verifies the server user and waits for explicit dashboard navigation', async () => {
  const f = fake(); let resolve!: (value: unknown) => void
  f.api.getUser.mockReturnValue(new Promise(done => { resolve = done }))
  const read = vi.spyOn(Storage.prototype, 'getItem'), open = vi.spyOn(indexedDB, 'open')
  mount('/auth/callback?code=synthetic-code&next=https://untrusted.example', f.service)
  expect(screen.getByRole('heading', { name: 'Confirming your email' })).toBeTruthy()
  await waitFor(() => expect(f.api.getUser).toHaveBeenCalledOnce())
  expect(screen.queryByRole('link', { name: 'Go to Dashboard' })).toBeNull()
  await act(async () => { resolve({ data: { user }, error: null }) })
  expect(screen.getByRole('heading', { name: 'Your email is confirmed' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: /Hello/ })).toBeNull()
  await userEvent.setup().click(screen.getByRole('link', { name: 'Go to Dashboard' }))
  expect(screen.getByRole('heading', { name: /Hello, Verified/ })).toBeTruthy()
  expect(read.mock.calls.some(([key]) => key === 'academic-hub-profile')).toBe(false)
  expect(open.mock.calls.every(([name]) => String(name).includes(':account:verified-user'))).toBe(true)
  expect(document.body.textContent).not.toContain('synthetic-code')
  expect(document.body.textContent).not.toContain('synthetic-access')
})
it.each([
  ['/auth/callback', 'invalid or incomplete'],
  ['/auth/callback?code=', 'invalid or incomplete'],
  ['/auth/callback?code=a&code=b', 'invalid or incomplete'],
  ['/auth/callback?error_code=otp_expired', 'expired'],
  ['/auth/callback?error=access_denied', 'invalid or incomplete'],
  ['/auth/callback?token_hash=synthetic&type=email', 'invalid or incomplete'],
  ['/auth/callback?code=x&type=recovery', 'invalid or incomplete'],
])('rejects invalid/expired/unsupported callback %s even with an existing session', async (path, message) => {
  const f = fake(); mount(path, f.service)
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(message))
  expect(f.api.getUser).not.toHaveBeenCalled()
  expect(screen.queryByRole('link', { name: 'Go to Dashboard' })).toBeNull()
})
it('keeps an expired SDK exchange separate from a previously saved valid session', async () => {
  const f = fake(); f.api.getSession.mockResolvedValue({ data: { session: null }, error: { code: 'flow_state_expired' } })
  mount('/auth/callback?code=expired-synthetic', f.service)
  expect((await screen.findByRole('alert')).textContent).toContain('expired')
  expect(f.api.getUser).not.toHaveBeenCalled()
})
it('shows network failure and allows a safe user-validation retry without re-consuming the code', async () => {
  const f = fake(); f.api.getUser.mockRejectedValueOnce(new TypeError('sensitive network details'))
  mount('/auth/callback?code=synthetic', f.service)
  expect((await screen.findByRole('alert')).textContent).toContain('Cannot reach')
  expect(document.body.textContent).not.toContain('sensitive network details')
  await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Your email is confirmed' })).toBeTruthy()
  expect(f.api.getUser).toHaveBeenCalledTimes(2)
  expect(f.api.getSession).toHaveBeenCalledOnce()
})
it.each([
  { ...user, id: 'another-user' }, { ...user, email_confirmed_at: undefined }, null,
])('does not confirm an unverified or mismatched server user: %j', async serverUser => {
  const f = fake(); f.api.getUser.mockResolvedValue({ data: { user: serverUser }, error: null }); mount('/auth/callback?code=synthetic', f.service)
  expect((await screen.findByRole('alert')).textContent).toContain('invalid or incomplete')
})
it('translates callback success immediately into Romanian', async () => {
  mount('/auth/callback?code=synthetic', fake().service)
  await screen.findByRole('heading', { name: 'Your email is confirmed' })
  await selectOption(userEvent.setup(), screen.getByRole('combobox', { name: 'Interface language' }), 'ro')
  expect(screen.getByRole('heading', { name: 'Adresa de email este confirmată' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Mergi la panoul principal' })).toBeTruthy()
})
it('restores signed-in root directly to the actual dashboard without an account detour or mock guest metrics', async () => {
  localStorage.setItem('academic-hub-profile', JSON.stringify({ name: 'PRIVATE GUEST', email: 'private@example.com', university: 'UNITBV', notifications: true }))
  mount('/', fake().service)
  expect(await screen.findByRole('heading', { name: /Hello, Verified/ })).toBeTruthy()
  expect(screen.queryByText('PRIVATE GUEST')).toBeNull()
  expect(screen.queryByText('24 hours')).toBeNull()
  expect(screen.getByText(/isolated for your signed-in account/)).toBeTruthy()
})
it('retains only safe callback intent, never callback tokens or raw descriptions', () => {
  const intent = inspectCallback('https://example.com/auth/callback?code=secret-code&error_code=otp_expired&error_description=private')
  expect(intent).toEqual({ kind: 'error', error: 'account.errors.expired' })
  expect(JSON.stringify(intent)).not.toContain('secret-code')
  expect(inspectCallback('https://example.com/not-callback?code=x')).toEqual({ kind: 'invalid' })
  expect(inspectCallback('https://example.com/auth/callback#access_token=secret')).toEqual({ kind: 'invalid' })
})
it.each(['ro', 'en'])('bundles a branded, email-safe %s template with supported URL variables and text fallback', lang => {
  const html = readFileSync(`docs/email-templates/confirm-signup.${lang}.html`, 'utf8')
  const text = readFileSync(`docs/email-templates/confirm-signup.${lang}.txt`, 'utf8')
  const doc = new DOMParser().parseFromString(html, 'text/html')
  expect(doc.documentElement.lang).toBe(lang)
  expect(doc.querySelector('h1')?.textContent).toBeTruthy()
  expect(doc.querySelectorAll('a[href="{{ .ConfirmationURL }}"]')).toHaveLength(2)
  expect(doc.querySelector('table[role="presentation"]')).toBeTruthy()
  expect(doc.querySelector('script,form,iframe,img')).toBeNull()
  expect(html).not.toMatch(/localhost|127\.0\.0\.1|sb_secret|service_role/i)
  expect(text).toContain('{{ .ConfirmationURL }}'); expect(text).toContain('Academic Hub')
})

it('uses a genuine registration session to enter the dashboard when confirmation is not required', async () => {
  const f = fake(); f.api.getSession.mockResolvedValue({ data: { session: null }, error: null })
  f.api.register.mockImplementation(async () => { f.emit('SIGNED_IN', session); return { data: { session, user }, error: null } })
  mount('/register', f.service); const ui = userEvent.setup()
  await screen.findByLabelText('Full name')
  await ui.type(screen.getByLabelText('Full name'), 'Verified Student')
  await ui.type(screen.getByLabelText('Email address'), 'student@example.com')
  await ui.type(screen.getByLabelText('Password', { exact: true }), 'Synthetic-123!')
  await ui.type(screen.getByLabelText('Confirm password'), 'Synthetic-123!')
  await ui.click(screen.getByRole('button', { name: 'Register' }))
  expect(await screen.findByRole('heading', { name: /Hello, Verified/ })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Check your inbox' })).toBeNull()
})
it('does not let an early auth event bypass pending SDK callback initialization', async () => {
  const f = fake(); let resolve!: (value: unknown) => void
  f.api.getSession.mockReturnValue(new Promise(done => { resolve = done }))
  mount('/auth/callback?code=synthetic', f.service)
  await act(async () => { f.emit('SIGNED_IN', session) })
  expect(f.api.getUser).not.toHaveBeenCalled()
  expect(screen.getByRole('heading', { name: 'Confirming your email' })).toBeTruthy()
  await act(async () => { resolve({ data: { session: null }, error: { code: 'flow_state_expired' } }) })
  expect(screen.getByRole('alert').textContent).toContain('expired')
  expect(f.api.getUser).not.toHaveBeenCalled()
})
it('supports focus/Escape in the profile menu and keeps settings inside the main layout', async () => {
  mount('/dashboard', fake().service); const ui = userEvent.setup()
  await screen.findByRole('heading', { name: /Hello, Verified/ })
  const summary = screen.getByText('Verified Student').closest('summary')!
  summary.focus(); expect(document.activeElement).toBe(summary); await ui.click(summary)
  expect(summary.closest('details')?.open).toBe(true)
  await ui.keyboard('{Escape}'); expect(summary.closest('details')?.open).toBe(false); expect(document.activeElement).toBe(summary)
  await ui.click(summary)
  await ui.click(screen.getAllByRole('link', { name: 'Account settings' })[0])
  expect(screen.getByRole('heading', { name: 'Account settings' })).toBeTruthy()
  expect(document.querySelector('.app-shell')).toBeTruthy()
  expect(document.querySelector('.auth-page')).toBeNull()
})

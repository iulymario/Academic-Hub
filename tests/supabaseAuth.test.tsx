import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js'
import { AppContent } from '../src/App'
import { AuthProvider } from '../src/auth/AuthContext'
import { authError, createAuthService } from '../src/auth/service'
import type { AuthService } from '../src/auth/service'
import { publicConfig } from '../src/auth/client'
import { assertPublicKeyOnly } from '../src/auth/config'
import i18n, { i18nReady } from '../src/i18n'

const session = (id = 'account-a'): Session => ({ access_token: 'synthetic', refresh_token: 'synthetic', expires_in: 3600, token_type: 'bearer', user: { id, aud: 'authenticated', email: `${id}@example.com`, created_at: '', app_metadata: {}, user_metadata: { full_name: id } } })
function fake(initial: Session | null = null) {
  let listener: (event: AuthChangeEvent, session: Session | null) => void = () => {}
  const unsubscribe = vi.fn()
  const api = {
    getUser: vi.fn().mockResolvedValue({ data: { user: { ...session().user, email_confirmed_at: '2026-10-14T08:00:00Z' } }, error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session: initial }, error: null }),
    subscribe: vi.fn(fn => { listener = fn; return { unsubscribe } }),
    login: vi.fn().mockResolvedValue({ data: { session: null }, error: { code: 'invalid_credentials' } }),
    register: vi.fn().mockResolvedValue({ data: { session: null, user: { id: 'synthetic' } }, error: null }),
    logout: vi.fn(async () => { listener('SIGNED_OUT', null); return { error: null } }),
    reset: vi.fn().mockResolvedValue({ data: {}, error: null }),
    updatePassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
  }
  return { api, service: api as unknown as AuthService, emit: (event: AuthChangeEvent, next: Session | null) => listener(event, next), unsubscribe }
}
async function mount(path: string, service: AuthService | null) {
  const view = render(<MemoryRouter initialEntries={[path]}><AuthProvider service={service}><AppContent /></AuthProvider></MemoryRouter>)
  await waitFor(() => expect(screen.queryByText('Restoring your Academic Hub session…')).toBeNull())
  return view
}
async function loginFields() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email address'), 'student@example.com')
  await user.type(screen.getByLabelText('Password', { exact: true }), 'Example-123!')
  return user
}
beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('accepts only public frontend keys and fails closed for secrets, malformed URLs and placeholders', () => {
  const env = { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuvwxyz' }
  expect(publicConfig(env)).toEqual({ url: env.VITE_SUPABASE_URL, key: env.VITE_SUPABASE_PUBLISHABLE_KEY })
  expect(publicConfig({})).toBeNull()
  expect(publicConfig({ ...env, VITE_SUPABASE_URL: 'http://example.com' })).toBeNull()
  expect(publicConfig({ ...env, VITE_SUPABASE_URL: 'https://example.com/?secret=x' })).toBeNull()
  expect(publicConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_never_allowed' })).toBeNull()
  expect(publicConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_REPLACE_WITH_PUBLIC_KEY' })).toBeNull()
  const jwt = (role: string) => `header.${btoa(JSON.stringify({ role }))}.signature`
  expect(publicConfig({ VITE_SUPABASE_URL: env.VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: jwt('anon') })).toBeTruthy()
  expect(publicConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: jwt('service_role') })).toBeNull()
})
it('uses documented SDK calls with fixed local redirects and local-only logout', async () => {
  const auth = { initialize: vi.fn().mockResolvedValue({ error: null }), getSession: vi.fn(), onAuthStateChange: vi.fn(() => ({ data: { subscription: {} } })), signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), resetPasswordForEmail: vi.fn(), updateUser: vi.fn() }
  const service = createAuthService({ auth } as unknown as SupabaseClient)
  await service.login('  a@example.com ', 'secret'); await service.register(' Name ', ' a@example.com ', 'secret')
  await service.reset(' a@example.com '); await service.updatePassword('new-secret'); await service.logout()
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret' })
  expect(auth.signUp).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret', options: { data: { full_name: 'Name' }, emailRedirectTo: `${location.origin}/auth/callback` } })
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@example.com', { redirectTo: `${location.origin}/update-password` })
  expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-secret' })
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
})
it('registers through Supabase and shows verification required without fabricating a session', async () => {
  const f = fake(); await mount('/register', f.service)
  const user = await loginFields(); await user.type(screen.getByLabelText('Full name'), 'Student Example')
  await user.type(screen.getByLabelText('Confirm password', { exact: true }), 'Example-123!')
  await user.click(screen.getByRole('button', { name: 'Register' }))
  expect(f.api.register).toHaveBeenCalledWith('Student Example', 'student@example.com', 'Example-123!')
  expect(screen.getByRole('status').textContent).toContain('Check your email')
  expect(screen.queryByRole('heading', { name: 'Account settings' })).toBeNull()
  expect(Object.values(localStorage).join(' ')).not.toContain('Example-123!')
})
it('logs in to the dashboard and exposes account settings/logout through the profile menu', async () => {
  const f = fake(); f.api.login.mockImplementation(async () => { f.emit('SIGNED_IN', session()); return { data: { session: session() }, error: null } })
  await mount('/login', f.service); const user = await loginFields(); await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('heading', { name: /Hello, account-a/ })).toBeTruthy()
  await user.click(screen.getByText('account-a'))
  await user.click(screen.getAllByRole('link', { name: 'Account settings' })[0])
  expect(await screen.findByRole('heading', { name: 'Account settings' })).toBeTruthy()
  expect(screen.getByText(/account-a@example.com/)).toBeTruthy()
  await user.click(screen.getAllByRole('button', { name: 'Log out of this browser' })[0])
  expect(await screen.findByRole('heading', { name: 'Welcome to your study workspace.' })).toBeTruthy()
})
it.each([
  [{ code: 'invalid_credentials' }, 'The email or password is incorrect.'],
  [{ code: 'email_not_confirmed' }, 'Confirm your email address before signing in.'],
  [{ name: 'AuthRetryableFetchError' }, 'Cannot reach authentication services.'],
])('shows translated service errors without claiming success: %j', async (error, message) => {
  const f = fake(); f.api.login.mockResolvedValue({ data: { session: null }, error }); await mount('/login', f.service)
  const user = await loginFields(); await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(screen.getByRole('alert').textContent).toContain(message)
})
it('disables repeated login requests while pending and handles a rejected network request', async () => {
  const f = fake(); let reject!: (e: unknown) => void
  f.api.login.mockReturnValue(new Promise((_resolve, fail) => { reject = fail }))
  await mount('/login', f.service); const user = await loginFields(); await user.click(screen.getByRole('button', { name: 'Log in' }))
  const button = screen.getByRole('button', { name: 'Please wait…' }) as HTMLButtonElement
  expect(button.disabled).toBe(true); await user.click(button); expect(f.api.login).toHaveBeenCalledTimes(1)
  await act(async () => { reject(new TypeError('network')) })
  expect(screen.getByRole('alert').textContent).toContain('Cannot reach')
})
it('protects account routes, restores a session and cleans up the auth listener', async () => {
  const guest = await mount('/account', null); expect(screen.getByRole('heading', { name: 'Welcome to your study workspace.' })).toBeTruthy(); guest.unmount()
  const f = fake(session()); const view = await mount('/account', f.service)
  expect(await screen.findByRole('heading', { name: 'Account settings' })).toBeTruthy()
  view.unmount(); expect(f.unsubscribe).toHaveBeenCalledOnce()
})
it('keeps accounts out of the shared guest profile/files/drafts and requires explicit logout to enter demo', async () => {
  localStorage.setItem('academic-hub-profile', JSON.stringify({ name: 'PRIVATE GUEST', email: 'guest@example.com', university: 'UNITBV', notifications: false }))
  const read = vi.spyOn(Storage.prototype, 'getItem'), open = vi.spyOn(indexedDB, 'open')
  const f = fake(session()); await mount('/dashboard', f.service)
  expect(await screen.findByRole('heading', { name: /Hello, account-a/ })).toBeTruthy()
  expect(screen.queryByText('PRIVATE GUEST')).toBeNull()
  expect(read.mock.calls.some(([key]) => key === 'academic-hub-profile')).toBe(false); expect(open.mock.calls.every(([name]) => String(name).includes(':account:account-a'))).toBe(true)
  await act(async () => { f.emit('SIGNED_IN', session('account-b')) })
  expect(screen.getByRole('heading', { name: /Hello, account-b/ })).toBeTruthy()
  const user = userEvent.setup(); await user.click(screen.getAllByRole('link', { name: 'Continue in demo mode' })[0])
  expect(screen.getByText(/This workspace is shared/)).toBeTruthy(); expect(f.api.logout).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Log out and enter guest workspace' }))
  expect(await screen.findByRole('heading', { name: /Hello.*PRIVATE/ })).toBeTruthy()
  expect(localStorage.getItem('academic-hub-profile')).toContain('PRIVATE GUEST')
})
it('requests password reset and never reports that an account exists or an email was delivered', async () => {
  const f = fake(); await mount('/forgot-password', f.service); const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email address'), 'student@example.com'); await user.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(f.api.reset).toHaveBeenCalledWith('student@example.com')
  expect(screen.getByRole('status').textContent).toContain('If an eligible account exists')
})
it('shows reset failures and rejects invalid recovery links even with a normal session', async () => {
  const f = fake(); f.api.reset.mockRejectedValue(new TypeError('network')); const view = await mount('/forgot-password', f.service)
  const user = userEvent.setup(); await user.type(screen.getByLabelText('Email address'), 'student@example.com'); await user.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(screen.getByRole('alert').textContent).toContain('Cannot reach'); view.unmount()
  await mount('/update-password', fake(session()).service)
  expect(screen.getByRole('alert').textContent).toContain('expired'); expect(screen.queryByLabelText('Password')).toBeNull()
})
it('updates passwords only after a recovery event, with validation and confirmed success', async () => {
  const f = fake(); await mount('/update-password', f.service)
  await act(async () => { f.emit('PASSWORD_RECOVERY', session()) })
  const user = userEvent.setup(); await user.type(screen.getByLabelText('Password', { exact: true }), 'Updated-123!'); await user.type(screen.getByLabelText('Confirm password'), 'Wrong-123!')
  await user.click(screen.getByRole('button', { name: 'Update password' })); expect(f.api.updatePassword).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toContain('Passwords do not match')
  await user.clear(screen.getByLabelText('Confirm password')); await user.type(screen.getByLabelText('Confirm password'), 'Updated-123!')
  f.api.updatePassword.mockResolvedValueOnce({ error: { code: 'weak_password' } })
  await user.click(screen.getByRole('button', { name: 'Update password' })); expect(screen.getByRole('alert').textContent).toContain('security requirements')
  await user.click(screen.getByRole('button', { name: 'Update password' })); expect(screen.getByRole('status').textContent).toContain('Supabase confirmed')
})
it('shows missing configuration and leaves guest access available', async () => {
  await mount('/login', null); const user = await loginFields(); await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(screen.getByRole('alert').textContent).toContain('configuration is missing')
  await user.click(screen.getByRole('link', { name: 'Continue in demo mode' })); expect(screen.getByRole('heading', { name: /Hello/ })).toBeTruthy()
})
it('distinguishes failed callback links without exposing raw server errors', async () => {
  await mount('/auth/callback', fake().service)
  expect(screen.getByRole('alert').textContent).toContain('invalid or incomplete')
  expect(authError({ message: 'secret backend data' })).toBe('account.errors.generic')
})

it('surfaces SDK callback initialization failures instead of accepting an old stored session', async () => {
  const auth = { initialize: vi.fn().mockResolvedValue({ error: { code: 'flow_state_expired' } }), getSession: vi.fn().mockResolvedValue({ data: { session: session() }, error: null }) }
  const result = await createAuthService({ auth } as unknown as SupabaseClient).getSession()
  expect(result.data.session).toBeNull(); expect(result.error?.code).toBe('flow_state_expired'); expect(auth.getSession).not.toHaveBeenCalled()
})
it('requires explicit guest entry after session restoration fails and never reads private guest records first', async () => {
  const f = fake(); f.api.getSession.mockRejectedValue(new TypeError('network'))
  const read = vi.spyOn(Storage.prototype, 'getItem'); await mount('/', f.service)
  expect(await screen.findByRole('heading', { name: 'Welcome to your study workspace.' })).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain('Cannot reach')
  expect(read.mock.calls.some(([key]) => key === 'academic-hub-profile')).toBe(false)
  const user = userEvent.setup(); await user.click(screen.getByRole('link', { name: 'Continue in demo mode' }))
  expect(screen.getByText(/This workspace is shared/)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Log out and enter guest workspace' }))
  expect(await screen.findByRole('heading', { name: /Hello/ })).toBeTruthy()
})
it('keeps the account boundary closed when logout fails', async () => {
  const f = fake(session()); f.api.logout.mockRejectedValue(new TypeError('network')); await mount('/demo', f.service)
  const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Log out and enter guest workspace' }))
  expect(screen.getByRole('alert').textContent).toContain('Cannot reach')
  expect(screen.queryByRole('heading', { name: /Hello/ })).toBeNull()
})
it('rejects a callback without verification evidence despite an existing session and arbitrary return URL', async () => {
  await mount('/auth/callback?next=https://untrusted.example', fake(session()).service)
  expect(screen.getByRole('alert').textContent).toContain('invalid or incomplete')
})

it('preserves in-memory planner changes across login navigation and demo return', async () => {
  await mount('/study-planner', null); const user = userEvent.setup()
  await user.click(screen.getByRole('checkbox', { name: 'Show demo planner entries' }))
  const taskChecks = () => screen.getAllByRole('button').filter(button => button.hasAttribute('aria-pressed'))
  const before = taskChecks()[0].getAttribute('aria-pressed')
  await user.click(taskChecks()[0]); const after = taskChecks()[0].getAttribute('aria-pressed'); expect(after).not.toBe(before)
  await user.click(screen.getByRole('link', { name: i18n.t('auth.accountAccess') }))
  await user.click(screen.getByRole('link', { name: 'Continue in demo mode' }))
  await user.click(screen.getAllByRole('link', { name: i18n.t('common.planner') })[0])
  await user.click(screen.getByRole('checkbox', { name: 'Show demo planner entries' }))
  expect(taskChecks()[0].getAttribute('aria-pressed')).toBe(after)
})

it('refuses privileged keys at Vite startup/build without disclosing their values', () => {
  const secret = 'sb_secret_synthetic-never-ship'
  expect(() => assertPublicKeyOnly({ VITE_SUPABASE_PUBLISHABLE_KEY: secret })).toThrow(/privileged Supabase key/)
  try { assertPublicKeyOnly({ VITE_SUPABASE_ANON_KEY: secret }) } catch (e) { expect(String(e)).not.toContain(secret) }
  expect(() => assertPublicKeyOnly({ VITE_SUPABASE_ANON_KEY: `h.${btoa(JSON.stringify({ role: 'service_role' }))}.s` })).toThrow()
  expect(() => assertPublicKeyOnly({})).not.toThrow()
})

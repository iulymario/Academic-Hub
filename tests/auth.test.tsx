import { selectOption } from './selectHelper'
// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language'
import { validateAuthForm } from '../src/auth/validation'
import { storeDocuments, listDocuments, getDocumentBlob } from '../src/data/documentStorage'
import { assignmentIdentity, stageAssignmentFiles } from '../src/assignments/drafts'
import { saveAssignmentDraft, loadAssignmentDraft } from '../src/data/assignmentDraftStorage'

const valid = { fullName: 'Demo Student', email: 'student@example.com', password: 'UI-only-123!', confirmPassword: 'UI-only-123!' }
const mount = (path = '/login') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
beforeEach(async () => {
  localStorage.clear(); await i18nReady; await i18n.changeLanguage('en')
  vi.stubGlobal('crypto', webcrypto); window.scrollTo = vi.fn()
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('navigates between the public login/register/reset routes and preserves a clear demo path', async () => {
  const user = userEvent.setup(); mount()
  expect(screen.getByRole('heading', { name: 'Welcome to your study workspace.' })).toBeTruthy()
  const nav = screen.getByRole('navigation', { name: 'Academic Hub access' })
  await user.click(within(nav).getByRole('link', { name: 'Register' }))
  expect(screen.getByRole('heading', { name: 'A place for your journey.' })).toBeTruthy()
  expect(screen.getByLabelText('Full name')).toBeTruthy()
  await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Log in' }))
  await user.click(screen.getByRole('link', { name: 'Forgot password?' }))
  expect(screen.getByRole('heading', { name: 'Password reset' })).toBeTruthy()
  expect(screen.getByText(/This does not reset your UNITBV password/)).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Email address' })).toBeTruthy()
  await user.click(screen.getByRole('link', { name: 'Back to login' }))
  await user.click(screen.getByRole('link', { name: 'Continue in demo mode' }))
  expect(screen.getByRole('heading', { name: /Hello/ })).toBeTruthy()
})
it('shows inline required/email/password errors with accessible descriptions and focuses the first invalid input', async () => {
  const user = userEvent.setup(); mount()
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  const email = screen.getByLabelText('Email address') as HTMLInputElement
  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(email)
  expect(document.getElementById(email.getAttribute('aria-describedby')!)!.textContent).toBe('Enter your email address.')
  expect(screen.getByRole('alert').textContent).toContain('highlighted fields')
  await user.type(email, 'not-an-email')
  await user.type(screen.getByLabelText('Password', { exact: true }), 'short')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
  expect(screen.getByText('Password must contain 8–128 characters.')).toBeTruthy()
})
it('validates registration required fields and mismatches, and never fabricates account creation', async () => {
  const user = userEvent.setup(); mount('/register')
  await user.click(screen.getByRole('button', { name: 'Register' }))
  expect(screen.getByText('Enter your full name.')).toBeTruthy()
  expect(screen.getByText('Confirm your password.')).toBeTruthy()
  await user.type(screen.getByLabelText('Full name'), valid.fullName)
  await user.type(screen.getByLabelText('Email address'), valid.email)
  await user.type(screen.getByLabelText('Password', { exact: true }), valid.password)
  await user.type(screen.getByLabelText('Confirm password', { exact: true }), 'different-123')
  await user.click(screen.getByRole('button', { name: 'Register' }))
  expect(screen.getByText('Passwords do not match.')).toBeTruthy()
  await user.clear(screen.getByLabelText('Confirm password', { exact: true }))
  await user.type(screen.getByLabelText('Confirm password', { exact: true }), valid.password)
  await user.click(screen.getByRole('button', { name: 'Register' }))
  expect(screen.getByRole('alert').textContent).toContain('Supabase configuration is missing or invalid')
  expect(fetch).not.toHaveBeenCalled()
  expect(Object.values(localStorage).join(' ')).not.toContain(valid.password)
  expect(screen.queryByRole('checkbox')).toBeNull() // no fabricated legal consent
})
it('toggles each password independently using keyboard-friendly buttons with correct autocomplete', async () => {
  const user = userEvent.setup(); mount('/register')
  const password = screen.getByLabelText('Password', { exact: true }) as HTMLInputElement
  const confirm = screen.getByLabelText('Confirm password', { exact: true }) as HTMLInputElement
  expect(password.type).toBe('password'); expect(confirm.type).toBe('password')
  expect(password.autocomplete).toBe('new-password'); expect(confirm.autocomplete).toBe('new-password')
  await user.type(password, valid.password)
  const toggle = screen.getByRole('button', { name: 'Show: Password' }); toggle.focus(); await user.keyboard(' ')
  expect(password.type).toBe('text'); expect(confirm.type).toBe('password')
  expect(screen.getByRole('button', { name: 'Hide: Password' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'Hide: Password' }))
  expect(password.type).toBe('password'); expect(password.value).toBe(valid.password)
})
it('removes the misleading remember-me control, reports missing configuration on login and does not persist credentials or a session', async () => {
  const user = userEvent.setup(); mount()
  expect(screen.queryByRole('checkbox', { name: 'Remember me' })).toBeNull()
  expect(screen.getByText(/Supabase keeps this Academic Hub session/)).toBeTruthy()
  expect((screen.getByLabelText('Password', { exact: true }) as HTMLInputElement).autocomplete).toBe('current-password')
  await user.type(screen.getByLabelText('Email address'), valid.email)
  await user.type(screen.getByLabelText('Password', { exact: true }), valid.password)
  const before = { ...localStorage }
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(screen.getByRole('alert').textContent).toContain('Supabase configuration is missing or invalid')
  expect({ ...localStorage }).toEqual(before)
  expect(await listDocuments()).toEqual([])
  expect(fetch).not.toHaveBeenCalled()
})
it('switches RO/EN instantly, translates inline errors and persists language across auth navigation', async () => {
  const user = userEvent.setup(); mount('/register')
  await user.click(screen.getByRole('button', { name: 'Register' }))
  await selectOption(user, screen.getByRole('combobox', { name: i18n.t('common.language') }), 'ro')
  expect(screen.getByLabelText('Nume complet')).toBeTruthy()
  expect(screen.getByText('Introdu numele complet.')).toBeTruthy()
  expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ro')
  await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Conectare' }))
  expect(screen.getByRole('button', { name: 'Conectează-te' })).toBeTruthy()
  await selectOption(user, screen.getByRole('combobox', { name: i18n.t('common.language') }), 'en')
  expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
})
it('preserves cached files, assignment draft bytes and the existing profile when entering demo from registration', async () => {
  const profile = { name: 'Existing Student', email: 'local@example.com', university: 'UNITBV', notifications: false }
  localStorage.setItem('academic-hub-profile', JSON.stringify(profile))
  localStorage.setItem('retained-preference', 'unchanged')
  await storeDocuments([{ metadata: { id: 'cached', courseKey: 'unitbv-browser:unitbv-visible-239', section: 'general', name: 'local.txt', mime: 'text/plain', size: 5, origin: 'upload', createdAt: '2026-01-01' }, blob: new Blob(['local']) }])
  const identity = assignmentIdentity('https://elearning.unitbv.ro/course/view.php?id=239', { type: 'assignment', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=439' })
  const draft = await saveAssignmentDraft(identity, await stageAssignmentFiles([], [new File(['draft'], 'draft.txt', { type: 'text/plain' })]), 0)
  const user = userEvent.setup(); mount('/register')
  await user.type(screen.getByLabelText('Full name'), 'Different Demo Name')
  await user.click(screen.getByRole('link', { name: 'Continue in demo mode' }))
  expect(screen.getByRole('heading', { name: /Hello.*Existing/ })).toBeTruthy()
  expect(localStorage.getItem('academic-hub-profile')).toBe(JSON.stringify(profile))
  expect(localStorage.getItem('retained-preference')).toBe('unchanged')
  expect(await (await getDocumentBlob('cached'))!.text()).toBe('local')
  expect((await loadAssignmentDraft(identity))?.revision).toBe(draft.revision)
  expect(await (await loadAssignmentDraft(identity))!.files[0].blob.text()).toBe('draft')
})
it('bundles an attributed image locally and provides a compact mobile layout without hotlinked photos', () => {
  mount()
  const photo = document.querySelector('.auth-photo') as HTMLImageElement
  expect(photo.getAttribute('src')).toBe('/images/library-david-iliff.jpg')
  expect(readFileSync('public/images/library-david-iliff.jpg').subarray(0, 3)).toEqual(Buffer.from([255, 216, 255]))
  expect(screen.getByRole('link', { name: 'CC BY-SA 4.0' }).getAttribute('href')).toBe('https://creativecommons.org/licenses/by-sa/4.0/')
  const css = readFileSync('src/components/auth/auth.css', 'utf8')
  expect(css).toContain('@media (max-width: 850px)'); expect(css).toContain('height: 150px')
  expect(css).toContain('backdrop-filter: blur(18px)'); expect(css).toContain('prefers-reduced-motion')
})
it.each([
  ['empty name', { ...valid, fullName: '   ' }, 'fullName'],
  ['long name', { ...valid, fullName: 'a'.repeat(101) }, 'fullName'],
  ['bad email', { ...valid, email: 'a@@b.com' }, 'email'],
  ['long email', { ...valid, email: 'a'.repeat(255) + '@b.com' }, 'email'],
  ['short password', { ...valid, password: '1234567' }, 'password'],
  ['long password', { ...valid, password: 'a'.repeat(129) }, 'password'],
  ['mismatch', { ...valid, confirmPassword: 'otherpass' }, 'confirmPassword'],
] as const)('rejects %s with a translatable error key', (_label, fields, key) => {
  expect(validateAuthForm('register', fields)[key]).toMatch(/^auth.errors./)
})
it('accepts the documented boundaries and ignores register-only fields for login', async () => {
  expect(validateAuthForm('register', { ...valid, password: 'a'.repeat(8), confirmPassword: 'a'.repeat(8) })).toEqual({})
  expect(validateAuthForm('register', { ...valid, password: 'a'.repeat(128), confirmPassword: 'a'.repeat(128) })).toEqual({})
  expect(validateAuthForm('login', { ...valid, fullName: '', confirmPassword: '' })).toEqual({})
  await act(async () => { await i18n.changeLanguage('ro') })
})

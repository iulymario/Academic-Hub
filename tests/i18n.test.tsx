import { selectOption } from './selectHelper'
import './documentSetup'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { initialLanguage, LANGUAGE_STORAGE_KEY, localeFor, resolveLanguage } from '../src/i18n/language'
import ro from '../src/locales/ro.json'
import en from '../src/locales/en.json'

function mount(path = '/settings') { return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>) }
function flatten(value: object, prefix = ''): Record<string, string> {
  return Object.fromEntries(Object.entries(value).flatMap(([key, child]) => {
    const full = prefix ? `${prefix}.${key}` : key
    return typeof child === 'string' ? [[full, child]] : Object.entries(flatten(child, full))
  }))
}

beforeEach(async () => {
  await i18nReady
  localStorage.clear()
  await i18n.changeLanguage('ro')
  window.scrollTo = vi.fn()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('cataloagele au aceleași chei și aceiași parametri de interpolare', () => {
  const romanian = flatten(ro), english = flatten(en)
  expect(Object.keys(english).sort()).toEqual(Object.keys(romanian).sort())
  for (const [key, value] of Object.entries(romanian)) {
    expect(english[key].trim().length).toBeGreaterThan(0)
    expect(english[key].match(/\{\{.*?\}\}/g)?.sort()).toEqual(value.match(/\{\{.*?\}\}/g)?.sort())
  }
})

it('preferința salvată are prioritate; limbile nesuportate folosesc româna', () => {
  expect(resolveLanguage('en', 'ro-RO')).toBe('en')
  expect(resolveLanguage('ro', 'en-GB')).toBe('ro')
  expect(resolveLanguage(null, 'en-US')).toBe('en')
  expect(resolveLanguage(null, 'fr-FR')).toBe('ro')
  expect(resolveLanguage('invalid', 'de-DE')).toBe('ro')
  expect(resolveLanguage(null)).toBe('ro')
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
  expect(initialLanguage()).toBe('en')
  expect(new Intl.NumberFormat(localeFor('ro')).format(2.5)).toBe('2,5')
  expect(new Intl.NumberFormat(localeFor('en')).format(2.5)).toBe('2.5')
})

it('selectoarele din antet și Setări se sincronizează instantaneu și păstrează profilul editat', async () => {
  const user = userEvent.setup()
  mount()
  const selectors = screen.getAllByRole('combobox', { name: 'Limba interfeței' })
  expect(selectors).toHaveLength(2)
  const name = screen.getByRole('textbox', { name: 'Nume complet' })
  await user.clear(name)
  await user.type(name, 'Maria Popescu')
  await selectOption(user, selectors[0], 'en')
  expect(screen.getByRole('heading', { name: 'Your profile' })).toBeTruthy()
  expect(screen.getAllByRole('combobox', { name: 'Interface language' }).map(select => (select as HTMLSelectElement).value)).toEqual(['en', 'en'])
  expect((screen.getByRole('textbox', { name: 'Full name' }) as HTMLInputElement).value).toBe('Maria Popescu')
  expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
  expect(document.documentElement.lang).toBe('en')
  expect(document.title).toBe('Academic Hub | Your study workspace')
  await selectOption(user, screen.getAllByRole('combobox', { name: 'Interface language' })[1], 'ro')
  expect(screen.getByRole('heading', { name: 'Profilul tău' })).toBeTruthy()
  expect(screen.getAllByRole('combobox', { name: 'Limba interfeței' }).map(select => (select as HTMLSelectElement).value)).toEqual(['ro', 'ro'])
  await user.click(screen.getByRole('button', { name: 'Salvează modificările' }))
  expect(JSON.parse(localStorage.getItem('academic-hub-profile')!).name).toBe('Maria Popescu')
})

describe.each(['ro', 'en'] as const)('rute în %s', language => {
  it.each([
    ['/', 'Bună, Student 👋', 'Hello, Student 👋'],
    ['/courses', 'Materiile mele', 'My courses'],
    ['/courses/databases', 'Baze de date', 'Baze de date'],
    ['/study-planner', 'Planificator', 'Study planner'],
    ['/settings', 'Setări', 'Settings'],
    ['/login', 'Bine ai venit în spațiul tău de studiu.', 'Welcome to your study workspace.'],
    ['/elearning', 'Conectare e-Learning', 'e-Learning connection'],
    ['/missing', 'Pagina nu a fost găsită', 'Page not found'],
  ])('%s afișează traducerile', async (path, romanian, english) => {
    await i18n.changeLanguage(language)
    mount(path)
    expect(screen.getByRole('heading', { name: language === 'ro' ? romanian : english })).toBeTruthy()
    if (path === '/') expect(screen.queryByTitle(language === 'ro' ? '2,5 ore de studiu' : '2.5 study hours')).toBeNull()
  })
})

it('importul, mesajul afișat și datele persistate funcționează în ambele limbi fără a traduce titlurile', async () => {
  const user = userEvent.setup()
  await i18n.changeLanguage('en')
  const view = mount('/elearning')
  await user.click(screen.getByRole('button', { name: 'Import demo courses' }))
  await screen.findByText(/4 courses added, 0 updated/)
  await selectOption(user, screen.getByRole('combobox', { name: 'Interface language' }), 'ro')
  expect(screen.getByText(/4 cursuri adăugate, 0 actualizate/)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /Sincronizează/ }))
  await screen.findByText(/5 fișiere noi, 0 fișiere actualizate/)
  await selectOption(user, screen.getByRole('combobox', { name: 'Limba interfeței' }), 'en')
  await user.click(screen.getByRole('link', { name: 'View imported courses →' }))
  expect(screen.getByRole('heading', { name: 'ASD – IE 2' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Econometrie – Seminar' })).toBeTruthy()
  await user.click(screen.getByRole('link', { name: /ASD – IE 2/ }))
  expect(screen.getByText('Vlad Monescu')).toBeTruthy()
  expect(screen.getByText('Anunțuri')).toBeTruthy()
  expect(screen.getByText('Teme proiect')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Sections and activities' })).toBeTruthy()
  view.unmount()
  expect(initialLanguage()).toBe('en')
  mount('/courses?source=all')
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(8)
  expect(screen.getByRole('heading', { name: 'ASD – IE 2' })).toBeTruthy()
})

it('filtrul materiilor rămâne stabil la schimbarea limbii', async () => {
  const user = userEvent.setup()
  mount('/courses?source=all')
  await selectOption(user, screen.getByRole('combobox', { name: 'Domeniul materiei' }), 'Economie')
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
  await selectOption(user, screen.getByRole('combobox', { name: 'Limba interfeței' }), 'en')
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'Contabilitate' })).toBeTruthy()
  expect((screen.getByRole('combobox', { name: 'Subject category' }) as HTMLSelectElement).value).toBe('Economie')
})

it('erorile deja afișate se traduc când limba se schimbă', async () => {
  localStorage.setItem('academic-hub-elearning-v1', '{invalid')
  const user = userEvent.setup()
  mount('/elearning')
  expect(screen.getByRole('alert').textContent).toContain('Datele e-Learning nu au putut fi citite')
  await selectOption(user, screen.getByRole('combobox', { name: 'Limba interfeței' }), 'en')
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Saved e-Learning data could not be read'))
})

it('validarea formularelor folosește limba aleasă și împiedică salvarea unui nume gol', async () => {
  const user = userEvent.setup()
  mount('/settings')
  const name = screen.getByRole('textbox', { name: 'Nume complet' }) as HTMLInputElement
  await user.clear(name)
  await user.click(screen.getByRole('button', { name: 'Salvează modificările' }))
  expect(name.validationMessage).toBe('Completează acest câmp.')
  expect(localStorage.getItem('academic-hub-profile')).toBeNull()
  await selectOption(user, screen.getAllByRole('combobox', { name: 'Limba interfeței' })[0], 'en')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(name.validationMessage).toBe('Please fill in this field.')
})

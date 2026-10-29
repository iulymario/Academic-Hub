import { selectOption } from './selectHelper'
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import Courses from '../src/pages/Courses'
import { CatalogProvider } from '../src/hooks/useCatalog'
import { DocumentProvider } from '../src/hooks/useDocuments'
import { CATALOG_STORAGE_KEY, courseKey, defaultCatalogPreferences, readCatalogPreferences, selectCourses } from '../src/data/catalogPreferences'
import { courses } from '../src/data/mock'
import { MockELearningProvider } from '../src/providers/MockELearningProvider'
import { emptySnapshot, saveELearningStorage } from '../src/data/elearningStorage'
import i18n, { i18nReady } from '../src/i18n'

const mount = (path = '/courses?source=all') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
const titles = () => screen.getAllByRole('heading', { level: 3 }).map(node => node.textContent)

beforeEach(async () => {
  await i18nReady
  localStorage.clear()
  await i18n.changeLanguage('en')
  window.scrollTo = vi.fn()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('searches title and professor instantly, including names without diacritics', async () => {
  const user = userEvent.setup()
  mount()
  const search = screen.getByRole('searchbox', { name: 'Filter courses' })
  await user.type(search, 'contabilitate')
  expect(titles()).toEqual(['Contabilitate'])
  await user.clear(search)
  await user.type(search, 'Mihai Dobre')
  expect(titles()).toEqual(['Informatică economică'])
  await user.clear(search)
  await user.type(search, 'informatica economica')
  expect(titles()).toEqual(['Informatică economică'])
  await user.clear(search)
  expect(titles()).toHaveLength(4)
})

it('favorites are separate keyboard-accessible buttons, persist on reload and remain shared with Dashboard', async () => {
  const user = userEvent.setup()
  let view = mount()
  const favorite = screen.getByRole('button', { name: 'Add “Baze de date” to favorites' })
  expect(favorite.closest('a')).toBeNull()
  favorite.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('button', { name: 'Remove “Baze de date” from favorites' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My courses')
  await user.click(screen.getByRole('button', { name: 'Favorites', exact: true }))
  expect(titles()).toEqual(['Baze de date'])
  view.unmount()
  view = mount('/courses?source=all&view=favorites')
  expect(titles()).toEqual(['Baze de date'])
  await user.click(screen.getByRole('button', { name: 'Remove “Baze de date” from favorites' }))
  expect(screen.getByRole('heading', { name: 'No favorite courses yet' })).toBeTruthy()
  view.unmount()
  mount('/')
  expect(screen.queryByRole('button', { name: 'Add “Baze de date” to favorites' })).toBeNull()
})

it('sort direction persists and changing language preserves the selected filters', async () => {
  const user = userEvent.setup()
  const view = mount()
  expect(titles()).toEqual(['Baze de date', 'Contabilitate', 'Informatică economică', 'Management'])
  await selectOption(user, screen.getByRole('combobox', { name: 'Sort by' }), 'desc')
  expect(titles()).toEqual(['Management', 'Informatică economică', 'Contabilitate', 'Baze de date'])
  view.unmount()
  mount()
  expect((screen.getByRole('combobox', { name: 'Sort by' }) as HTMLSelectElement).value).toBe('desc')
  await selectOption(user, screen.getByRole('combobox', { name: 'Subject category' }), 'Economie')
  await selectOption(user, screen.getByRole('combobox', { name: 'Interface language' }), 'ro')
  expect(titles()).toEqual(['Contabilitate'])
  expect((screen.getByRole('combobox', { name: 'Sortare' }) as HTMLSelectElement).value).toBe('desc')
  expect(screen.getByRole('button', { name: 'Toate cursurile' })).toBeTruthy()
})

it('source filtering composes with search and favorites; imported courses survive reload with their existing activities', async () => {
  const user = userEvent.setup()
  const view = mount('/elearning')
  await user.click(screen.getByRole('button', { name: 'Import demo courses' }))
  await screen.findByText(/4 courses added, 0 updated/)
  await user.click(screen.getByRole('link', { name: 'View imported courses →' }))
  expect(titles()).toHaveLength(8)
  await selectOption(user, screen.getByRole('combobox', { name: 'Source' }), 'demo')
  expect(titles()).toHaveLength(8)
  await user.click(screen.getByRole('button', { name: 'Add “ASD – IE 2” to favorites' }))
  await user.click(screen.getByRole('button', { name: 'Favorites', exact: true }))
  expect(titles()).toEqual(['ASD – IE 2'])
  view.unmount()
  mount('/courses?source=unitbv-demo&view=favorites')
  expect(titles()).toEqual(['ASD – IE 2'])
  await user.type(screen.getByRole('searchbox', { name: 'Filter courses' }), 'Monescu')
  expect(titles()).toEqual(['ASD – IE 2'])
  await user.click(screen.getByRole('link', { name: 'Open course: ASD – IE 2' }))
  expect(screen.getByRole('heading', { name: 'General' })).toBeTruthy()
  expect(screen.getByText('Anunțuri')).toBeTruthy()
  expect(screen.getByText('Teme proiect')).toBeTruthy()
})

it('shows distinct empty catalog, empty favorites and no matching results states', async () => {
  const user = userEvent.setup()
  const empty = render(<MemoryRouter><CatalogProvider><DocumentProvider><Courses courses={[]} /></DocumentProvider></CatalogProvider></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'Your catalog is empty' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Import demo courses' }).getAttribute('href')).toBe('/elearning')
  empty.unmount()
  mount('/courses?source=all&view=favorites')
  expect(screen.getByRole('heading', { name: 'No favorite courses yet' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Explore all courses' }))
  await selectOption(user, screen.getByRole('combobox', { name: 'Source' }), 'all')
  await user.type(screen.getByRole('searchbox', { name: 'Filter courses' }), 'does not exist')
  expect(screen.getByRole('heading', { name: 'No courses found' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  await selectOption(user, screen.getByRole('combobox', { name: 'Source' }), 'all')
  expect(titles()).toHaveLength(4)
})

it('handles corrupt storage and reports saving failures while keeping preferences in memory', async () => {
  expect(readCatalogPreferences({ getItem: () => '{invalid' }).preferences).toEqual(defaultCatalogPreferences())
  expect(readCatalogPreferences({ getItem: () => JSON.stringify({ version: 1, favorites: [], sort: 'invalid' }) }).warning).toBe('catalog.readError')
  const user = userEvent.setup()
  mount()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Blocked') })
  await user.click(screen.getByRole('button', { name: 'Add “Management” to favorites' }))
  expect(screen.getByRole('alert').textContent).toContain('Preferences could not be saved')
  expect(screen.getByRole('button', { name: 'Remove “Management” from favorites' }).getAttribute('aria-pressed')).toBe('true')
})

it('sorting does not mutate shared courses and stored favorites survive repeat demo imports', async () => {
  const originals = courses.map(course => course.id)
  selectCourses(courses, { query: '', category: 'all', source: 'all', favoritesOnly: false, favorites: [], sort: 'desc', locale: 'en-GB' })
  expect(courses.map(course => course.id)).toEqual(originals)
  const imported = await new MockELearningProvider().getCourses({ faculty: 'FSEAA' })
  localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify({ version: 1, favorites: [courseKey(imported[0])], sort: 'asc' }))
  saveELearningStorage(localStorage, { ...emptySnapshot(), courses: imported, lastImportAt: new Date().toISOString() })
  const user = userEvent.setup()
  mount('/elearning')
  await user.click(screen.getByRole('button', { name: /Sync Now/ }))
  await screen.findByText(/5 new files, 0 updated files/)
  await user.click(screen.getByRole('link', { name: 'View imported courses →' }))
  await user.click(screen.getByRole('button', { name: 'Favorites', exact: true }))
  expect(titles()).toEqual(['ASD – IE 2'])
})

import { selectOption } from './selectHelper'
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { demoELearningProvider } from '../src/providers/MockELearningProvider'
import { useELearning } from '../src/hooks/useELearning'
import { ELEARNING_RECOVERY_KEY, ELEARNING_STORAGE_KEY, emptySnapshot, readELearningStorage, saveELearningStorage } from '../src/data/elearningStorage'
import { listDocuments, storeDocuments } from '../src/data/documentStorage'

beforeEach(async () => { await i18nReady; localStorage.clear(); await i18n.changeLanguage('ro'); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('preserves valid saved courses when one synchronization resource is incompatible', async () => {
  const courses = await demoELearningProvider.listCourses()
  localStorage.setItem(ELEARNING_STORAGE_KEY, JSON.stringify({ ...emptySnapshot(), courses, lastImportAt: '2026-10-13T18:00:00Z', resources: [{ id: 'broken-sync-metadata' }] }))
  const result = readELearningStorage(localStorage)
  expect(result.snapshot.courses).toHaveLength(4)
  expect(result.warning).toBeTruthy()
})

it('does not report a persisted import success when localStorage rejects the write', async () => {
  const hook = renderHook(() => useELearning())
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError') })
  await act(async () => { await hook.result.current.importDemo() })
  expect(hook.result.current.message?.key).not.toBe('elearning.success')
  expect(hook.result.current.snapshot.courses).toHaveLength(0)
})

it('shows import feedback next to the import control rather than only below the tall synchronization panel', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/elearning']}><App /></MemoryRouter>)
  const button = screen.getByRole('button', { name: 'Importă cursurile demo' })
  const panel = button.closest('section')!
  await user.click(button)
  expect(await within(panel).findByText(/4 cursuri adăugate, 0 actualizate/)).toBeTruthy()
})

it('preserves imported demo subjects behind explicit source selection and restores them without provider calls', async () => {
  const user = userEvent.setup()
  const provider = vi.spyOn(demoELearningProvider, 'listCourses')
  let view = render(<MemoryRouter initialEntries={['/elearning']}><App /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  await screen.findByText(/4 cursuri adăugate, 0 actualizate/)
  await user.click(screen.getByRole('link', { name: 'Dashboard', exact: true }))
  for (const title of ['ASD – IE 2', 'Econometrie – Seminar', 'Etica în afaceri', 'Finanțe']) expect(screen.queryByRole('heading', { name: title })).toBeNull()
  expect(JSON.parse(localStorage.getItem(ELEARNING_STORAGE_KEY)!).courses).toHaveLength(4)
  await user.click(screen.getByRole('link', { name: 'Materiile mele', exact: true }))
  await selectOption(user, screen.getByRole('combobox', { name: i18n.t('catalog.source') }), 'all')
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(8)
  view.unmount()
  provider.mockClear()
  view = render(<MemoryRouter initialEntries={['/courses?source=all']}><App /></MemoryRouter>)
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(8)
  expect(provider).not.toHaveBeenCalled()
})

it('recovers valid records from incompatible data, backs up the original and preserves IndexedDB and favorites', async () => {
  const courses = await demoELearningProvider.listCourses()
  const resources = await demoELearningProvider.listCourseResources(courses[0].id)
  const original = JSON.stringify({ ...emptySnapshot(), version: 2, preferences: { faculty: 'IESC' },
    courses: [courses[0], { id: 'bad-course' }], resources: [resources[0], { id: 'bad-resource' }], lastImportAt: '2026-10-13T18:00:00Z' })
  localStorage.setItem(ELEARNING_STORAGE_KEY, original)
  localStorage.setItem('academic-hub-catalog-v1', JSON.stringify({ version: 1, favorites: [`unitbv-demo:${courses[0].id}`], sort: 'desc' }))
  const bytes = new Blob(['personal bytes'])
  await storeDocuments([{ metadata: { id: 'personal', courseKey: `unitbv-demo:${courses[0].id}`, section: 'general', name: 'Personal.txt', mime: 'text/plain', size: bytes.size, origin: 'upload', createdAt: new Date().toISOString() }, blob: bytes }])
  const initial = readELearningStorage(localStorage)
  expect(initial.snapshot.courses).toHaveLength(1)
  expect(initial.snapshot.resources).toHaveLength(1)
  expect(initial.snapshot.preferences.faculty).toBe('IESC')
  expect(localStorage.getItem(ELEARNING_STORAGE_KEY)).toBe(original)
  const hook = renderHook(() => useELearning())
  await act(async () => { await hook.result.current.importDemo() })
  expect(hook.result.current.snapshot.courses).toHaveLength(4)
  expect(hook.result.current.snapshot.resources).toHaveLength(1)
  expect(localStorage.getItem(ELEARNING_RECOVERY_KEY)).toBe(original)
  expect((await listDocuments())[0].id).toBe('personal')
  expect(JSON.parse(localStorage.getItem('academic-hub-catalog-v1')!).favorites).toEqual([`unitbv-demo:${courses[0].id}`])
  expect(readELearningStorage(localStorage).warning).toBe('')
})

it('preserves unreadable raw data on backup failure, displays the error and allows a later retry', async () => {
  const original = '{broken-json'
  localStorage.setItem(ELEARNING_STORAGE_KEY, original)
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/elearning']}><App /></MemoryRouter>)
  const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError') })
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  await screen.findByText(/Importul nu a putut fi salvat/)
  expect(screen.queryByText(/4 cursuri adăugate/)).toBeNull()
  expect(localStorage.getItem(ELEARNING_STORAGE_KEY)).toBe(original)
  expect((screen.getByRole('button', { name: 'Importă cursurile demo' }) as HTMLButtonElement).disabled).toBe(false)
  storage.mockRestore()
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  await screen.findByText(/4 cursuri adăugate, 0 actualizate/)
  expect(localStorage.getItem(ELEARNING_RECOVERY_KEY)).toBe(original)
})

it('shows real provider failures and malformed/empty payloads without false success or loss of saved courses', async () => {
  const courses = await demoELearningProvider.listCourses()
  saveELearningStorage(localStorage, { ...emptySnapshot(), courses: [courses[0]], lastImportAt: '2026-10-13T18:00:00Z' })
  const provider = vi.spyOn(demoELearningProvider, 'listCourses').mockRejectedValueOnce(new Error('Actual provider failure'))
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/elearning']}><App /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Importul demonstrativ a eșuat')
  expect(readELearningStorage(localStorage).snapshot.courses).toHaveLength(1)
  provider.mockResolvedValueOnce([])
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('listă goală sau date incompatibile'))
  expect(readELearningStorage(localStorage).snapshot.courses).toHaveLength(1)
})

it('reimport and repeated manual sync are deduplicated and report actual file change counts', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/elearning']}><App /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  await screen.findByText(/4 cursuri adăugate, 0 actualizate/)
  await user.click(screen.getByRole('button', { name: 'Importă cursurile demo' }))
  await screen.findByText(/0 cursuri adăugate, 4 actualizate/)
  await user.click(screen.getByRole('button', { name: /Sincronizează/ }))
  await screen.findByText(/5 fișiere noi, 0 fișiere actualizate/)
  await user.click(screen.getByRole('button', { name: /Sincronizează/ }))
  await screen.findByText(/0 fișiere noi, 0 fișiere actualizate/)
  const snapshot = readELearningStorage(localStorage).snapshot
  expect(snapshot.courses).toHaveLength(4)
  expect(snapshot.resources).toHaveLength(5)
  expect(snapshot.lastSuccessfulSyncAt).toBeTruthy()
})

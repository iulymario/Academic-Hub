import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import JSZip from 'jszip'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { useELearning } from '../src/hooks/useELearning'
import { DocumentProvider, useDocuments } from '../src/hooks/useDocuments'
import { demoELearningProvider, MockELearningProvider } from '../src/providers/MockELearningProvider'
import { synchronizeProvider } from '../src/providers/synchronize'
import { resourceDocumentId, ResourceDownloadError } from '../src/providers/resources'
import { resourceDocument, resolveProviderDocument } from '../src/documents/providerResources'
import { emptySnapshot, parseSnapshot, ELEARNING_STORAGE_KEY } from '../src/data/elearningStorage'
import { listDocuments, storeDocuments } from '../src/data/documentStorage'
import { courseKey } from '../src/data/catalogPreferences'
import * as files from '../src/documents/files'
import type { Course, ELearningProvider, ELearningResource } from '../src/types'

beforeEach(async () => {
  await i18nReady; localStorage.clear(); await i18n.changeLanguage('en'); window.scrollTo = vi.fn()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

async function fakeProvider() {
  const demo = new MockELearningProvider()
  const courses = await demo.listCourses()
  const resources = (await Promise.all(courses.map(course => demo.listCourseResources(course.id)))).flat()
  const provider: ELearningProvider = {
    id: demo.id, mode: 'demo', listCourses: vi.fn(async () => courses),
    listCourseResources: vi.fn(async id => resources.filter(resource => resource.courseId === id)),
    downloadResource: vi.fn(id => demo.downloadResource(id)),
  }
  return { provider, courses, resources }
}

it('never calls provider methods on startup, rerender, remount, or passage of time', async () => {
  const { provider } = await fakeProvider()
  vi.useFakeTimers()
  const view = renderHook(() => useELearning(provider))
  expect(view.result.current.status).toBe('idle')
  view.rerender()
  act(() => { vi.advanceTimersByTime(24 * 60 * 60 * 1000) })
  view.unmount()
  renderHook(() => useELearning(provider))
  expect(provider.listCourses).not.toHaveBeenCalled()
  expect(provider.listCourseResources).not.toHaveBeenCalled()
  expect(provider.downloadResource).not.toHaveBeenCalled()
})

it('manual sync persists metadata and time, detects updates and deduplicates resource IDs without downloading bytes', async () => {
  const { provider, resources } = await fakeProvider()
  const view = renderHook(() => useELearning(provider))
  await act(async () => { await view.result.current.syncNow() })
  expect(view.result.current.status).toBe('success')
  expect(view.result.current.snapshot.lastSyncSummary).toEqual({ newFiles: 5, updatedFiles: 0 })
  expect(provider.downloadResource).not.toHaveBeenCalled()
  expect(await listDocuments()).toHaveLength(0)
  const saved = JSON.parse(localStorage.getItem(ELEARNING_STORAGE_KEY)!)
  expect(saved.resources).toHaveLength(5)
  expect(saved.lastSuccessfulSyncAt).toBeTruthy()
  await act(async () => { await view.result.current.syncNow() })
  expect(view.result.current.snapshot.lastSyncSummary).toEqual({ newFiles: 0, updatedFiles: 0 })
  const updated = { ...resources[0], updatedAt: '2026-10-14T10:00:00.000Z', name: 'Material original.unknown-extension' }
  vi.mocked(provider.listCourseResources).mockImplementation(async id => resources.filter(resource => resource.courseId === id).flatMap(resource => resource.id === updated.id ? [updated, updated] : [resource]))
  await act(async () => { await view.result.current.syncNow() })
  expect(view.result.current.snapshot.resources).toHaveLength(5)
  expect(view.result.current.snapshot.lastSyncSummary).toEqual({ newFiles: 0, updatedFiles: 1 })
  expect(view.result.current.snapshot.resources.find(resource => resource.id === updated.id)?.name).toBe(updated.name)
  expect(provider.downloadResource).not.toHaveBeenCalled()
})

it('a failed listing or storage commit preserves the previous successful timestamp and resources', async () => {
  const { provider } = await fakeProvider()
  const view = renderHook(() => useELearning(provider))
  await act(async () => { await view.result.current.syncNow() })
  const previous = view.result.current.snapshot
  vi.mocked(provider.listCourseResources).mockRejectedValueOnce(new Error('Denied'))
  await act(async () => { await view.result.current.syncNow() })
  expect(view.result.current.status).toBe('error')
  expect(view.result.current.snapshot).toEqual(previous)
  expect(view.result.current.message?.key).toBe('sync.error')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota') })
  await act(async () => { await view.result.current.syncNow() })
  expect(view.result.current.status).toBe('error')
  expect(view.result.current.snapshot.lastSuccessfulSyncAt).toBe(previous.lastSuccessfulSyncAt)
  expect(view.result.current.message?.key).toBe('sync.saveError')
})

it('syncing state blocks repeated requests and faculty changes until the manual operation finishes', async () => {
  const { provider, courses } = await fakeProvider()
  let release!: (courses: Course[]) => void
  vi.mocked(provider.listCourses).mockImplementation(() => new Promise(resolve => { release = resolve }))
  const view = renderHook(() => useELearning(provider))
  let operation!: Promise<void>
  act(() => { operation = view.result.current.syncNow() })
  expect(view.result.current.status).toBe('syncing')
  act(() => { void view.result.current.syncNow(); view.result.current.selectFaculty('IESC') })
  expect(provider.listCourses).toHaveBeenCalledTimes(1)
  expect(view.result.current.snapshot.preferences.faculty).toBe('FSEAA')
  await act(async () => { release(courses); await operation })
  expect(view.result.current.status).toBe('success')
})

it('older saved imports migrate without loss and unknown provider payload fields are not persisted', async () => {
  const { provider, courses } = await fakeProvider()
  const legacy = { version: 1, preferences: { faculty: 'FSEAA' }, courses, lastImportAt: '2026-10-13T18:00:00Z' }
  const restored = parseSnapshot(JSON.stringify(legacy))
  expect(restored.courses).toEqual(courses)
  expect(restored.resources).toEqual([])
  expect(restored.lastSuccessfulSyncAt).toBeNull()
  const original = provider.listCourseResources
  provider.listCourseResources = async id => (await original(id)).map(resource => ({ ...resource, rawBinary: 'not-to-store' }))
  const result = await synchronizeProvider(provider, { faculty: 'FSEAA' }, [])
  expect(JSON.stringify(result.resources)).not.toContain('rawBinary')
})

it('the demo import button imports courses only; Sync Now discovers resources and ZIP fetches only the clicked course', async () => {
  const list = vi.spyOn(demoELearningProvider, 'listCourses')
  const resources = vi.spyOn(demoELearningProvider, 'listCourseResources')
  const bytes = vi.spyOn(demoELearningProvider, 'downloadResource')
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const user = userEvent.setup()
  let view = render(<MemoryRouter initialEntries={['/elearning']}><App /></MemoryRouter>)
  expect(list).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Import demo courses' }))
  await screen.findByText(/4 courses added, 0 updated/)
  expect(resources).not.toHaveBeenCalled()
  expect(JSON.parse(localStorage.getItem(ELEARNING_STORAGE_KEY)!).lastSuccessfulSyncAt).toBeNull()
  await user.click(screen.getByRole('button', { name: /Sync Now/ }))
  await screen.findByText(/5 new files, 0 updated files/)
  expect(resources).toHaveBeenCalledTimes(4)
  expect(bytes).not.toHaveBeenCalled()
  view.unmount()
  const count = list.mock.calls.length
  view = render(<MemoryRouter initialEntries={['/courses?source=demo']}><App /></MemoryRouter>)
  const card = screen.getByRole('link', { name: 'Open course: ASD – IE 2' }).closest('article')!
  await within(card).findByText('2 available files')
  expect(list.mock.calls.length).toBe(count)
  expect(bytes).not.toHaveBeenCalled()
  await user.click(within(card).getByRole('button', { name: 'Download all (.ZIP)' }))
  await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
  expect(bytes).toHaveBeenCalledTimes(2)
  const zip = await JSZip.loadAsync(await download.mock.calls[0][0].arrayBuffer())
  const paths = Object.keys(zip.files).filter(path => !zip.files[path].dir)
  expect(paths).toHaveLength(2)
  expect(paths.every(path => path.startsWith('ASD – IE 2/General/'))).toBe(true)
  expect(paths.some(path => path.endsWith('.csv'))).toBe(true)
  expect(await listDocuments()).toHaveLength(2)
  await user.click(within(card).getByRole('button', { name: 'Download all (.ZIP)' }))
  await waitFor(() => expect(download).toHaveBeenCalledTimes(2))
  expect(bytes).toHaveBeenCalledTimes(2)
})

it('resource byte cache is invalidated by update timestamp and preserves arbitrary original extensions', async () => {
  const { provider, resources } = await fakeProvider()
  const old = resources[0]
  await resolveProviderDocument(resourceDocument(old, 'demo'), [old], provider)
  expect(provider.downloadResource).toHaveBeenCalledTimes(1)
  const blob = new Blob(['new resource bytes'])
  const next = { ...old, updatedAt: '2026-10-15T09:00:00Z', name: 'Original file.custom-format', size: blob.size, mime: 'application/octet-stream' }
  vi.mocked(provider.downloadResource).mockResolvedValue(blob)
  const result = await resolveProviderDocument(resourceDocument(next, 'demo'), [next], provider)
  expect(await result?.text()).toBe('new resource bytes')
  expect(provider.downloadResource).toHaveBeenCalledTimes(2)
  const saved = await listDocuments()
  expect(saved).toHaveLength(1)
  expect(saved[0].id).toBe(resourceDocumentId(next))
  expect(saved[0].name).toBe('Original file.custom-format')
})

function Downloads({ course }: { course: Course }) {
  const { downloadZip, message, error, loading, busy } = useDocuments()
  return <><button disabled={loading || busy} onClick={() => void downloadZip([course])}>ZIP</button><p role="status">{message?.key}</p><p>{error}</p></>
}
it('inaccessible resources are skipped with explicit feedback while local ZIP bytes remain usable', async () => {
  const { provider, courses, resources } = await fakeProvider()
  const course = courses[0], resource = resources[0]
  vi.mocked(provider.downloadResource).mockRejectedValue(new ResourceDownloadError('inaccessible'))
  const local = new Blob(['student upload'])
  await storeDocuments([{ metadata: { id: 'local-upload', courseKey: courseKey(course), section: 'general', name: 'Personal.txt', mime: 'text/plain', size: local.size, origin: 'upload', createdAt: new Date().toISOString() }, blob: local }])
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const user = userEvent.setup()
  render(<DocumentProvider resources={[resource]} provider={provider}><Downloads course={course} /></DocumentProvider>)
  await waitFor(() => expect((screen.getByRole('button', { name: 'ZIP' }) as HTMLButtonElement).disabled).toBe(false))
  await user.click(screen.getByRole('button', { name: 'ZIP' }))
  await screen.findByText('documents.resourcePartial')
  const zip = await JSZip.loadAsync(await download.mock.calls[0][0].arrayBuffer())
  expect(Object.keys(zip.files).filter(path => !zip.files[path].dir)).toEqual(['ASD – IE 2/General/Personal.txt'])
})

it('download failures have typed clear errors and no empty ZIP is downloaded', async () => {
  const { provider, courses, resources } = await fakeProvider()
  const resource = resources[0]
  vi.mocked(provider.downloadResource).mockRejectedValue(new Error('Network failure'))
  await expect(resolveProviderDocument(resourceDocument(resource, 'demo'), [resource], provider)).rejects.toThrow('documents.resourceFailed')
  await expect(resolveProviderDocument(resourceDocument({ ...resource, downloadable: false }, 'demo'), [{ ...resource, downloadable: false }], provider)).rejects.toThrow('documents.resourceDenied')
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const user = userEvent.setup()
  render(<DocumentProvider resources={[resource]} provider={provider}><Downloads course={courses[0]} /></DocumentProvider>)
  await waitFor(() => expect((screen.getByRole('button', { name: 'ZIP' }) as HTMLButtonElement).disabled).toBe(false))
  await user.click(screen.getByRole('button', { name: 'ZIP' }))
  await screen.findByText('documents.resourceNone')
  expect(download).not.toHaveBeenCalled()
})

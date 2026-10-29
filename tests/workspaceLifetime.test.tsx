// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { webcrypto } from 'node:crypto'
import { getWorkspace, setWorkspace, workspaceStorage } from '../src/data/workspace'
import { createWorkspaceLifetime } from '../src/data/workspaceLifetime'
import { useWorkspaceLifetime } from '../src/hooks/useWorkspaceLifetime'
import { DocumentProvider, useDocuments } from '../src/hooks/useDocuments'
import { useBrowserCourses } from '../src/hooks/useBrowserCourses'
import { resourceDocument } from '../src/documents/providerResources'
import { listDocuments, getDocumentBlob } from '../src/data/documentStorage'
import { courseKey } from '../src/data/catalogPreferences'
import { courses } from '../src/data/mock'
import * as files from '../src/documents/files'
import * as zipBuilder from '../src/documents/createZip'
import * as bridge from '../src/providers/extensionBridge'
import * as batch from '../src/documents/courseBatch'
import { sha256 } from '../src/documents/unitbvDocuments'
import { importBrowserCourses, readBrowserCourses } from '../src/data/browserCourseImport'
import ExtensionDocumentImport from '../src/components/documents/ExtensionDocumentImport'
import ExtensionImport from '../src/pages/ExtensionImport'
import CourseBatchDownload from '../src/components/documents/CourseBatchDownload'
import i18n, { i18nReady } from '../src/i18n'

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const transfer = { extension: 'a'.repeat(32), code: '12345678-1234-1234-1234-123456789abc', kind: 'document' as const }
const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239'
const resourceUrl = 'https://elearning.unitbv.ro/mod/resource/view.php?id=82'
const record = { title: 'Private course', url: courseUrl, source: 'unitbv-visible-dom', sections: [{ id: 'id:44', title: 'General', position: 0, activities: [{ title: 'Private file', type: 'file', url: resourceUrl }] }] }
beforeEach(async () => {
  localStorage.clear(); vi.stubGlobal('crypto', webcrypto)
  await i18nReady; await i18n.changeLanguage('en')
  window.history.replaceState(null, '', '/')
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); setWorkspace('guest') })

it('invalidates an owner generation permanently on A → B → A, without invalidating repeated A renders', () => {
  setWorkspace('A'); const lifetime = createWorkspaceLifetime('A')
  setWorkspace('A'); expect(lifetime.active()).toBe(true)
  setWorkspace('B'); expect(lifetime.signal.aborted).toBe(true)
  setWorkspace('A'); expect(lifetime.active()).toBe(false)
  expect(() => lifetime.check()).toThrow('Workspace closed'); lifetime.dispose()
})

it('creates a new mounted lifetime under StrictMode and invalidates captured callbacks on unmount', () => {
  const { result, unmount } = renderHook(useWorkspaceLifetime, { wrapper: ({ children }) => <StrictMode>{children}</StrictMode> })
  const captured = result.current()!
  expect(captured.active()).toBe(true); unmount()
  expect(captured.active()).toBe(false); expect(captured.signal.aborted).toBe(true)
})

function providerHook() {
  const pending = deferred<Blob>()
  const resource = { id: 'private-resource', providerId: 'provider', courseId: courses[0].id, courseKey: courseKey(courses[0]), name: 'private.txt', section: 'general' as const, mime: 'text/plain', size: 4, updatedAt: '2026-10-19T00:00:00Z', downloadable: true }
  const provider = { id: 'provider', mode: 'authorized' as const, listCourses: async () => [], listCourseResources: async () => [resource], downloadResource: vi.fn(() => pending.promise) }
  const hook = renderHook(useDocuments, { wrapper: ({ children }: { children: ReactNode }) => <DocumentProvider resources={[resource]} provider={provider}>{children}</DocumentProvider> })
  return { ...hook, pending, provider, doc: resourceDocument(resource, provider.mode) }
}

it.each(['B', 'guest', 'A-again'])('suppresses a deferred private download after teardown/switch to %s and preserves A cache only', async next => {
  setWorkspace('A'); const save = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const hook = providerHook(); await waitFor(() => expect(hook.result.current.loading).toBe(false))
  let running!: Promise<unknown>
  act(() => { running = hook.result.current.download(hook.doc) })
  await waitFor(() => expect(hook.provider.downloadResource).toHaveBeenCalledOnce())
  hook.unmount(); setWorkspace(next === 'A-again' ? 'B' : next)
  if (next === 'A-again') setWorkspace('A')
  await act(async () => { hook.pending.resolve(new Blob(['safe'])); await running })
  expect(save).not.toHaveBeenCalled()
  expect(await listDocuments('B')).toHaveLength(0)
  expect(await listDocuments('guest')).toHaveLength(0)
  setWorkspace('A')
  expect(await (await getDocumentBlob(hook.doc.id, 'A'))!.text()).toBe('safe')
})

it.each(['A', 'B', 'guest'])('allows an active %s download and handles an invalidated provider rejection without unhandled errors', async owner => {
  setWorkspace(owner); const save = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  let hook = providerHook(); await waitFor(() => expect(hook.result.current.loading).toBe(false))
  let running!: Promise<unknown>
  act(() => { running = hook.result.current.download(hook.doc) })
  await waitFor(() => expect(hook.provider.downloadResource).toHaveBeenCalledOnce())
  await act(async () => { hook.pending.resolve(new Blob(['safe'])); expect(await running).toBe(true) })
  expect(save).toHaveBeenCalledOnce(); hook.unmount()
  hook = providerHook()
  // A distinct version forces a provider call rather than reusing the existing cache.
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  const storage = await import('../src/data/documentStorage')
  await storage.deleteDocument(hook.doc.id, owner)
  act(() => { running = hook.result.current.download(hook.doc) })
  await waitFor(() => expect(hook.provider.downloadResource).toHaveBeenCalledOnce())
  hook.unmount(); setWorkspace('B')
  await act(async () => { hook.pending.reject(new Error('network failure')); expect(await running).toBeUndefined() })
  expect(save).toHaveBeenCalledOnce()
})

it.each(['course', 'all', 'selection'])('blocks a late %s ZIP completion and progress after logout', async kind => {
  setWorkspace('A')
  const pending = deferred<Awaited<ReturnType<typeof zipBuilder.createCourseZip>>>()
  let progress!: (value: number) => void
  vi.spyOn(zipBuilder, 'createCourseZip').mockImplementation((_courses, _docs, _get, onProgress) => { progress = onProgress; return pending.promise })
  const save = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const hook = renderHook(useDocuments, { wrapper: ({ children }) => <DocumentProvider>{children}</DocumentProvider> })
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  let running!: Promise<unknown>
  act(() => { running = hook.result.current.downloadZip(kind === 'all' ? courses : [courses[0]], kind === 'selection' ? ['file'] : undefined) })
  await waitFor(() => expect(progress).toBeTypeOf('function'))
  hook.unmount(); setWorkspace('guest')
  await act(async () => { progress(100); pending.resolve({ bytes: new ArrayBuffer(4), included: 1, missing: [] }); await running })
  expect(save).not.toHaveBeenCalled()
})

it('stops ZIP assembly after a pending blob read is invalidated', async () => {
  setWorkspace('A'); const lifetime = createWorkspaceLifetime('A'), pending = deferred<Blob>()
  const metadata = { id: 'file', courseKey: courseKey(courses[0]), section: 'general' as const, name: 'private.txt', mime: 'text/plain', size: 4, origin: 'upload' as const, createdAt: '2026-10-19' }
  const started = vi.fn(() => pending.promise), progress = vi.fn()
  const running = zipBuilder.createCourseZip([courses[0]], [metadata], started, progress, lifetime.check)
  // Attach the rejection handler before releasing the deferred work.
  const rejected = expect(running).rejects.toThrow('Workspace closed')
  await waitFor(() => expect(started).toHaveBeenCalledOnce())
  setWorkspace('B'); progress.mockClear(); pending.resolve(new Blob(['safe']))
  await rejected; expect(progress).not.toHaveBeenCalled(); lifetime.dispose()
})

async function manifestFor(owner = getWorkspace()) {
  importBrowserCourses([record], workspaceStorage(owner), { allowNewSynchronized: true })
  const blob = new Blob(['%PDF-safe'], { type: 'application/pdf' })
  return { courseId: '239', courseUrl, resourceUrl, sectionId: 'id:44', sectionTitle: 'General', name: 'private.pdf', mime: 'application/pdf', size: blob.size, sha256: await sha256(await blob.arrayBuffer()) }
}
async function consentDocument() {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: i18n.t('unitbvDownload.review') }))
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: i18n.t('unitbvDownload.save') }))
}

it('ignores a delayed receiver chunk after unmount without storing partial bytes or changing history', async () => {
  setWorkspace('A'); const manifest = await manifestFor(), pending = deferred<any>()
  const request = vi.spyOn(bridge, 'requestExtensionDocument').mockImplementation(async (_, type) => type === 'documentChunk' ? pending.promise : { ok: true, manifest })
  const view = render(<MemoryRouter><ExtensionDocumentImport transfer={transfer} /></MemoryRouter>)
  await consentDocument(); await waitFor(() => expect(request).toHaveBeenCalledWith(transfer, 'documentChunk', { offset: 0 }))
  view.unmount(); setWorkspace('B'); const history = vi.spyOn(window.history, 'replaceState')
  await act(async () => { pending.resolve({ ok: true, offset: 0, nextOffset: 9, base64: btoa('%PDF-safe') }) })
  expect(await listDocuments('A')).toHaveLength(0); expect(await listDocuments('B')).toHaveLength(0)
  expect(history).not.toHaveBeenCalled(); expect(request.mock.calls.map(call => call[1])).not.toContain('documentComplete')
})

it('keeps an already committed receiver file in A but suppresses history after a delayed acknowledgement', async () => {
  setWorkspace('A'); const manifest = await manifestFor(), pending = deferred<any>()
  const request = vi.spyOn(bridge, 'requestExtensionDocument').mockImplementation(async (_, type) => type === 'documentComplete' ? pending.promise : type === 'documentChunk' ? { ok: true, offset: 0, nextOffset: 9, base64: btoa('%PDF-safe') } : { ok: true, manifest })
  const view = render(<MemoryRouter><ExtensionDocumentImport transfer={transfer} /></MemoryRouter>)
  await consentDocument(); await waitFor(() => expect(request).toHaveBeenCalledWith(transfer, 'documentComplete', { sha256: manifest.sha256 }))
  view.unmount(); setWorkspace('B'); const history = vi.spyOn(window.history, 'replaceState')
  await act(async () => { pending.resolve({ ok: true }) })
  expect(history).not.toHaveBeenCalled(); expect(await listDocuments('B')).toHaveLength(0)
  const [stored] = await listDocuments('A'); expect(await (await getDocumentBlob(stored.id, 'A'))!.text()).toBe('%PDF-safe')
})

function MetadataReceiver() { const catalog = useBrowserCourses(); return <ExtensionImport browserCourses={catalog} /> }
it.each(['confirm', 'acknowledgement'])('fences metadata import output when teardown happens during %s', async stage => {
  setWorkspace('A')
  window.history.replaceState(null, '', `/#extension=${transfer.extension}&transfer=${transfer.code}`)
  const pending = deferred<any>()
  const metadataRecord = { title: record.title, url: record.url, source: record.source }
  const review = vi.spyOn(bridge, 'requestExtensionCourseReview').mockImplementation(async (_, action) => action === 'confirm' && stage === 'confirm' ? pending.promise : { courses: [metadataRecord], syncAll: null })
  const ack = vi.spyOn(bridge, 'reportExtensionImport').mockImplementation(async () => { if (stage === 'acknowledgement') await pending.promise })
  const view = render(<MemoryRouter><MetadataReceiver /></MemoryRouter>), user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: i18n.t('extensionImport.review') }))
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: i18n.t('extensionImport.confirm') }))
  await waitFor(() => expect(stage === 'confirm' ? review : ack).toHaveBeenCalled())
  view.unmount(); setWorkspace('B'); const history = vi.spyOn(window.history, 'replaceState')
  await act(async () => { pending.resolve({ courses: [metadataRecord], syncAll: null }) })
  expect(history).not.toHaveBeenCalled()
  expect(readBrowserCourses(workspaceStorage('B')).snapshot.records).toHaveLength(0)
  expect(readBrowserCourses(workspaceStorage('A')).snapshot.records).toHaveLength(stage === 'confirm' ? 0 : 1)
})

it('aborts batch work on workspace change and rejects late batch progress/results and ZIP output', async () => {
  setWorkspace('A'); await manifestFor()
  const pending = deferred<batch.BatchReport>()
  let options!: Parameters<typeof batch.runCourseBatch>[1]
  vi.spyOn(batch, 'runCourseBatch').mockImplementation((_plan, value) => { options = value; return pending.promise })
  const save = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const view = render(<MemoryRouter><CourseBatchDownload courseId="239" /></MemoryRouter>), user = userEvent.setup()
  await user.click(screen.getByRole('checkbox', { name: i18n.t('batchDownload.consent') }))
  await user.click(screen.getByRole('button', { name: i18n.t('documents.cardZip') }))
  await waitFor(() => expect(options).toBeDefined())
  view.unmount(); setWorkspace('B'); expect(options.signal.aborted).toBe(true)
  await act(async () => {
    const result: batch.BatchReport = { stage: 'finished', completed: 1, total: 1, bytes: 0, downloaded: 1, reused: 0, failures: 0, title: 'private', failed: [], documentIds: [], cancelled: false }
    options.progress(result); pending.resolve(result)
  })
  expect(save).not.toHaveBeenCalled(); expect(await listDocuments('B')).toHaveLength(0)
})

it.each(['course', 'folder'])('blocks late %s batch ZIP completion after switching away and back without relying on unmount', async kind => {
  setWorkspace('A')
  const folderUrl = 'https://elearning.unitbv.ro/mod/folder/view.php?id=28031'
  importBrowserCourses([{ ...record, sections: [{ ...record.sections[0], activities: [
    { title: 'Folder', type: 'folder', url: folderUrl },
    { title: 'PDF', type: 'file', url: 'https://elearning.unitbv.ro/pluginfile.php/44/mod_folder/content/0/test.pdf', parentFolderUrl: folderUrl },
  ] }] }], workspaceStorage('A'), { allowNewSynchronized: true })
  const result: batch.BatchReport = { stage: 'finished', completed: 1, total: 1, bytes: 0, downloaded: 0, reused: 1, failures: 0, title: '', failed: [], documentIds: [], cancelled: false }
  vi.spyOn(batch, 'runCourseBatch').mockResolvedValue(result)
  const pending = deferred<Awaited<ReturnType<typeof zipBuilder.createCourseZip>>>()
  let progress!: (value: number) => void
  vi.spyOn(zipBuilder, 'createCourseZip').mockImplementation((_courses, _docs, _get, onProgress) => { progress = onProgress; return pending.promise })
  const save = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  render(<MemoryRouter><CourseBatchDownload courseId="239" folderUrl={kind === 'folder' ? folderUrl : undefined} /></MemoryRouter>)
  const user = userEvent.setup()
  await user.click(screen.getByRole('checkbox', { name: i18n.t('batchDownload.consent') }))
  await user.click(screen.getByRole('button', { name: i18n.t('documents.cardZip') }))
  await waitFor(() => expect(progress).toBeTypeOf('function'))
  act(() => { setWorkspace('B'); setWorkspace('A') })
  await act(async () => { progress(100); pending.resolve({ bytes: new ArrayBuffer(4), included: 1, missing: [] }) })
  expect(save).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: i18n.t('batchDownload.partialZip') })).toBeNull()
})

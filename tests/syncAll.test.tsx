// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { webcrypto } from 'node:crypto'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import { visibleOverviewLinks } from '../extension/sync-all-jobs.js'
import { syncAllSummary } from '../extension/sync-all-contract.js'
import { importBrowserCourses, readBrowserCourses, browserCatalog } from '../src/data/browserCourseImport'
import { CATALOG_STORAGE_KEY, courseKey } from '../src/data/catalogPreferences'
import { storeDocuments, listDocuments, getDocumentBlob } from '../src/data/documentStorage'
import { assignmentIdentity, stageAssignmentFiles } from '../src/assignments/drafts'
import { saveAssignmentDraft, loadAssignmentDraft } from '../src/data/assignmentDraftStorage'
import i18n, { i18nReady } from '../src/i18n'

const extension = 'a'.repeat(32)
const record = (id: number) => ({ title: `Course ${id}`, url: `https://elearning.unitbv.ro/course/view.php?id=${id}`, source: 'unitbv-visible-dom', professor: `Visible professor ${id}` })
const captured = (id: number) => ({ ...record(id), professor: undefined, sections: [{ id: 'id:1', title: 'General', position: 0, activities: [{ title: 'Real visible resource', type: 'file', url: `https://elearning.unitbv.ro/mod/resource/view.php?id=${id + 100}` }, { title: 'Assignment', type: 'assignment', url: `https://elearning.unitbv.ro/mod/assign/view.php?id=${id + 200}`, deadlineText: 'Due: 20 October 2026' }] }] })
const records = [record(239), record(240)]
const summary = { state: 'completed', discovered: 3, processed: 3, successful: 2, failed: 1, skippedCards: 1, skippedActivities: 0, failures: [{ ...record(241), error: 'syncAllRestricted' }] }

beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); vi.stubGlobal('crypto', webcrypto); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); window.dispatchEvent(new Event('unload')); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules(); document.body.replaceChildren() })
async function worker(discovered = records) {
  vi.resetModules()
  const data: Record<string, any> = {}, tabs = new Map<number, any>([[1, { id: 1, url: 'https://elearning.unitbv.ro/my/courses.php', status: 'complete' }]])
  let internalListener: any, externalListener: any, removed: any
  let counter = 9
  const chrome = {
    runtime: { id: extension, getURL: (file: string) => `chrome-extension://${extension}/${file}`, onMessage: { addListener: (fn: any) => { internalListener = fn } }, onMessageExternal: { addListener: (fn: any) => { externalListener = fn } } },
    storage: { session: { get: vi.fn(async (keys: string | string[]) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(key => [key, structuredClone(data[key])]))), set: vi.fn(async (values: object) => { Object.assign(data, structuredClone(values)) }), remove: vi.fn(async (keys: string | string[]) => { (Array.isArray(keys) ? keys : [keys]).forEach(key => delete data[key]) }) } },
    tabs: { query: vi.fn(async () => [tabs.get(1)]), create: vi.fn(async (options: any) => { const tab = { id: ++counter, url: options.url, status: 'complete' }; tabs.set(tab.id, tab); return tab }),
      update: vi.fn(async (id: number, options: any) => { const tab = { ...tabs.get(id), ...options, status: 'complete' }; tabs.set(id, tab); return tab }),
      get: vi.fn(async (id: number) => { if (!tabs.has(id)) throw new Error('No tab'); return tabs.get(id) }),
      remove: vi.fn(async (id: number) => { tabs.delete(id); removed?.(id) }), onRemoved: { addListener: (fn: any) => { removed = fn } } },
    scripting: { executeScript: vi.fn(async (options: any) => [{ result: options.files?.[0] === 'content-script.js' ? { courses: discovered, skipped: 1 } : options.func ? discovered.map(course => course.url) : { courses: [captured(Number(new URL(tabs.get(options.target.tabId).url).searchParams.get('id')))], skipped: 0 } }]) },
  }
  vi.stubGlobal('chrome', chrome)
  await import('../extension/background.js')
  const popupSender = { id: extension, url: chrome.runtime.getURL('popup.html') }
  const controller = () => ({ id: extension, url: chrome.runtime.getURL('sync-all.html'), tab: { id: data.syncAllJob.controllerTabId }, frameId: 0 })
  const call = (message: any, sender = popupSender) => new Promise<any>(resolve => { const accepted = internalListener(message, sender, resolve); if (accepted === false) resolve({ denied: true }) })
  const control = (type: string, extra = {}) => call({ type, id: data.syncAllJob?.id, ...extra }, controller())
  const external = (message: any, sender: any) => new Promise<any>(resolve => externalListener(message, sender, resolve))
  return { chrome, data, tabs, call, control, external, controller }
}

it('filters membership to visible enrolled overview links, excluding recent-course blocks, hidden cards and foreign links', () => {
  document.body.innerHTML = `<section class="block_myoverview"><a href="https://elearning.unitbv.ro/course/view.php?id=239">Enrolled</a><a href="https://elearning.unitbv.ro/course/view.php?id=239&extra=discard">Same</a><div hidden><a href="https://elearning.unitbv.ro/course/view.php?id=240">Hidden</a></div><a href="https://evil.example/course/view.php?id=241">Foreign</a></section><section class="block_recentlyaccessedcourses"><a href="https://elearning.unitbv.ro/course/view.php?id=242">Recent only</a></section>`
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  expect(visibleOverviewLinks()).toEqual([record(239).url])
  document.body.innerHTML = '<div class="courses">Unknown course listing</div>'
  expect(visibleOverviewLinks()).toBeNull()
})

it('does not discover or navigate at startup, deduplicates discovery and starts course visits only on explicit approval', async () => {
  const { chrome, data, call, control } = await worker([...records, record(239)])
  expect(chrome.tabs.query).not.toHaveBeenCalled(); expect(chrome.tabs.create).not.toHaveBeenCalled()
  const start = await call({ type: 'syncAllStart' })
  expect(start).toMatchObject({ ok: true, job: { state: 'prepared', discovered: 2, processed: 0 } })
  expect(chrome.tabs.create).toHaveBeenCalledOnce()
  expect(chrome.tabs.create.mock.calls[0][0].url).toContain('/sync-all.html')
  expect(data.syncAllJob.results).toEqual([])
  await control('syncAllState')
  expect(chrome.tabs.create).toHaveBeenCalledOnce()
})

it('synchronizes several courses sequentially using the original parser and cleans its one temporary course tab', async () => {
  const { chrome, data, tabs, call, control } = await worker()
  await call({ type: 'syncAllStart' })
  const first = await control('syncAllNext')
  expect(first).toMatchObject({ ok: true, job: { processed: 1, successful: 1, failed: 0, state: 'running' } })
  expect(data.syncAllJob.results[0].professor).toBe('Visible professor 239')
  expect(data.syncAllJob.results[0].sections[0].activities[1].type).toBe('assignment')
  const second = await control('syncAllNext')
  expect(second).toMatchObject({ ok: true, job: { processed: 2, successful: 2, state: 'completed' } })
  expect(chrome.tabs.create).toHaveBeenCalledTimes(2) // controller + one owned university tab
  expect(chrome.tabs.update).toHaveBeenCalledExactlyOnceWith(11, { url: record(240).url, active: false })
  expect(chrome.tabs.remove).toHaveBeenCalledWith(11)
  expect(tabs.has(1)).toBe(true); expect(tabs.has(10)).toBe(true); expect(tabs.has(11)).toBe(false)
  const files = chrome.scripting.executeScript.mock.calls.map(([options]) => options.files?.[0]).filter(Boolean)
  expect(files).toEqual(['content-script.js', 'course-page.js', 'course-page.js'])
  expect(data.detected).toBeUndefined() // not silently imported or promoted
})

it('reports partial failures without dropping successes or importing title-only data as synchronized', async () => {
  const { chrome, data, call, control } = await worker()
  await call({ type: 'syncAllStart' })
  chrome.tabs.get.mockImplementationOnce(async () => ({ id: 11, url: 'https://elearning.unitbv.ro/login/index.php', status: 'complete' }))
  expect(await control('syncAllNext')).toMatchObject({ job: { processed: 1, failed: 1, successful: 0 } })
  expect(await control('syncAllNext')).toMatchObject({ job: { processed: 2, failed: 1, successful: 1, state: 'completed' } })
  expect(data.syncAllJob.results.map((course: any) => course.url)).toEqual([record(240).url])
  expect(data.syncAllJob.failures[0].error).toBe('syncAllRestricted')
})

it.each(['https://evil.example/course/view.php?id=239', 'https://elearning.unitbv.ro/course/view.php?id=999'])('rejects redirects to %s before reading course contents', async url => {
  const { chrome, call, control } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  chrome.tabs.get.mockImplementationOnce(async () => ({ id: 11, url, status: 'complete' }))
  expect(await control('syncAllNext')).toMatchObject({ job: { successful: 0, failed: 1, state: 'completed' } })
  expect(chrome.scripting.executeScript.mock.calls.filter(([options]) => options.files?.[0] === 'course-page.js')).toHaveLength(0)
})

it('requires the correct authenticated overview and a recognized enrollment container, with honest guided fallback', async () => {
  const { chrome, call, tabs } = await worker()
  tabs.set(1, { id: 1, url: record(239).url })
  expect(await call({ type: 'syncAllStart' })).toMatchObject({ ok: false, error: 'syncAllOverview' })
  tabs.set(1, { id: 1, url: 'https://elearning.unitbv.ro/my/courses.php' })
  chrome.scripting.executeScript.mockImplementationOnce(async () => [{ result: { courses: records } }]).mockImplementationOnce(async () => [{ result: null }])
  expect(await call({ type: 'syncAllStart' })).toMatchObject({ ok: false, error: 'syncAllUnsupported' })
  expect(chrome.tabs.create).not.toHaveBeenCalled()
})

it('skips overview courses outside the enrolled block even when the normal detector sees them', async () => {
  const { chrome, call } = await worker()
  chrome.scripting.executeScript.mockImplementationOnce(async () => [{ result: { courses: records } }]).mockImplementationOnce(async () => [{ result: [record(239).url] }])
  expect(await call({ type: 'syncAllStart' })).toMatchObject({ job: { discovered: 1, skippedCards: 1 } })
})

it('cancels an active parse, stops subsequent courses and closes only its owned tab', async () => {
  const { chrome, data, call, control, tabs } = await worker()
  await call({ type: 'syncAllStart' })
  chrome.scripting.executeScript.mockImplementationOnce(() => new Promise(() => {}))
  const pending = control('syncAllNext')
  await waitFor(() => expect(data.syncAllJob.workerTabId).toBe(11))
  expect(await control('syncAllCancel')).toMatchObject({ job: { state: 'cancelled', processed: 0, successful: 0 } })
  expect(await pending).toMatchObject({ job: { state: 'cancelled' } })
  expect(tabs.has(1)).toBe(true); expect(tabs.has(11)).toBe(false)
  expect(await control('syncAllNext')).toMatchObject({ ok: false })
})

it('preserves previously captured successes after cancellation and allows reviewing only those results', async () => {
  const { data, call, control } = await worker()
  await call({ type: 'syncAllStart' }); await control('syncAllNext'); await control('syncAllCancel')
  const imported = await control('syncAllImport', { origin: 'http://localhost:5173' })
  expect(imported.ok).toBe(true)
  expect(data.transfer.courses).toHaveLength(1)
  expect(data.transfer.syncAll).toMatchObject({ state: 'cancelled', discovered: 2, processed: 1, successful: 1 })
})

it('times out a loading course, reports the failure and releases its tab and timers', async () => {
  vi.useFakeTimers()
  const { chrome, call, control } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  chrome.tabs.get.mockImplementation(async () => ({ id: 11, url: record(239).url, status: 'loading' }))
  const next = control('syncAllNext')
  await vi.advanceTimersByTimeAsync(25_001)
  expect(await next).toMatchObject({ job: { state: 'completed', failed: 1, failures: [{ error: 'syncAllTimeout' }] } })
  expect(chrome.tabs.remove).toHaveBeenCalledWith(11)
  expect(vi.getTimerCount()).toBe(0)
})

it('rejects concurrent steps and unsupported parser responses without duplicate course results', async () => {
  const { chrome, data, call, control } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  let resolve: (value: any) => void = () => {}
  chrome.scripting.executeScript.mockImplementationOnce(() => new Promise(finish => { resolve = finish }))
  const first = control('syncAllNext')
  await waitFor(() => expect(data.syncAllJob.workerTabId).toBe(11))
  expect(await control('syncAllNext')).toMatchObject({ ok: false, error: 'syncAllBusy' })
  resolve([{ result: { courses: [record(239)] } }])
  expect(await first).toMatchObject({ job: { failed: 1, successful: 0 } })
})

it('marks a persisted in-flight job interrupted after worker replacement and never automatically resumes', async () => {
  const { data, chrome, call, control } = await worker()
  await call({ type: 'syncAllStart' })
  data.syncAllJob.state = 'processing'; data.syncAllJob.workerTabId = 99
  expect(await control('syncAllState')).toMatchObject({ job: { state: 'interrupted', processed: 0 } })
  expect(chrome.tabs.remove).toHaveBeenCalledWith(99)
  expect(chrome.scripting.executeScript).toHaveBeenCalledTimes(2) // discovery only
})

it('cancels and cleans up when the controller tab closes', async () => {
  const { chrome, data, call, control } = await worker()
  await call({ type: 'syncAllStart' }); await control('syncAllNext')
  await chrome.tabs.remove(data.syncAllJob.controllerTabId)
  await waitFor(() => expect(data.syncAllJob.state).toBe('cancelled'))
  expect(chrome.tabs.remove).toHaveBeenCalledWith(11)
})

it('rejects forged controllers, external requests and foreign import origins', async () => {
  const { data, call, control, controller, external } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  expect(await call({ type: 'syncAllNext', id: data.syncAllJob.id }, { ...controller(), tab: { id: 999 } })).toMatchObject({ ok: false })
  expect(await call({ type: 'syncAllNext' }, { id: extension, url: 'https://evil.example' } as any)).toMatchObject({ denied: true })
  expect(await external({ type: 'syncAllStart' }, { url: 'https://evil.example', tab: { id: 999 } })).toMatchObject({ ok: false })
  await control('syncAllNext')
  expect(await control('syncAllImport', { origin: 'https://evil.example' })).toMatchObject({ ok: false })
})

it('uses the existing one-time bound review/confirmation bridge with validated bulk summaries', async () => {
  const { data, call, control, external } = await worker([record(239)])
  await call({ type: 'syncAllStart' }); await control('syncAllNext'); await control('syncAllImport', { origin: 'http://localhost:5173' })
  const sender = { url: 'http://localhost:5173/extension-import', origin: 'http://localhost:5173', tab: { id: data.transfer.tabId }, frameId: 0 }
  const code = data.transfer.code
  expect(await external({ type: 'confirm', code }, sender)).toMatchObject({ ok: false })
  expect(await external({ type: 'review', code }, sender)).toMatchObject({ ok: true, syncAll: { successful: 1, processed: 1 } })
  expect(await external({ type: 'confirm', code }, sender)).toMatchObject({ ok: true, courses: [{ sections: expect.any(Array) }], syncAll: { successful: 1 } })
  expect(await external({ type: 'confirm', code }, sender)).toMatchObject({ ok: false })
})

it('imports new captured courses through the existing merger, preserves stable IDs and leaves the individual import-first guard intact', () => {
  expect(() => importBrowserCourses([captured(239)], localStorage)).toThrow('courseSync.importFirst')
  const first = importBrowserCourses([captured(239), captured(240)], localStorage, { allowNewSynchronized: true })
  expect(first.added).toBe(2)
  expect(importBrowserCourses([captured(239), captured(240)], localStorage, { allowNewSynchronized: true })).toMatchObject({ added: 0, updated: 0, unchanged: 2 })
  expect(readBrowserCourses(localStorage).snapshot.records).toHaveLength(2)
  const courses = browserCatalog(readBrowserCourses(localStorage).snapshot)
  expect(courses.map(course => course.moodleId)).toEqual([239, 240])
  expect(courses[0].sections[0].activities).toHaveLength(2)
})

it('keeps cached resources, assignment draft bytes, favorites and failed-course metadata unchanged', async () => {
  importBrowserCourses(records, localStorage)
  const catalog = browserCatalog(readBrowserCourses(localStorage).snapshot), key = courseKey(catalog[0])
  const preference = JSON.stringify({ version: 1, favorites: [key], sort: 'desc' }); localStorage.setItem(CATALOG_STORAGE_KEY, preference)
  const blob = new Blob(['cached professor resource'])
  await storeDocuments([{ metadata: { id: 'cached', courseKey: key, origin: 'upload', name: 'Resource.txt', size: blob.size, mime: 'text/plain', section: 'general', createdAt: '2026-01-01' }, blob }])
  const identity = assignmentIdentity(record(239).url, { type: 'assignment', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=439' })
  const draft = await saveAssignmentDraft(identity, await stageAssignmentFiles([], [new File(['private draft'], 'Work.txt', { type: 'text/plain' })]), 0)
  importBrowserCourses([captured(239)], localStorage, { allowNewSynchronized: true })
  expect(readBrowserCourses(localStorage).snapshot.records.find(course => course.url === record(240).url)).toEqual(records[1])
  expect(await (await getDocumentBlob('cached'))!.text()).toBe('cached professor resource')
  expect(await listDocuments()).toHaveLength(1)
  expect((await loadAssignmentDraft(identity))?.revision).toBe(draft.revision)
  expect(await (await loadAssignmentDraft(identity))!.files[0].blob.text()).toBe('private draft')
  expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(preference)
})

it('rejects invalid bulk summaries instead of presenting fake success', () => {
  expect(syncAllSummary(summary).failed).toBe(1)
  for (const invalid of [{ ...summary, successful: 3 }, { ...summary, failures: [] }, { ...summary, state: 'success' }, { ...summary, failures: [{ ...summary.failures[0], url: 'https://evil.example' }] }]) expect(() => syncAllSummary(invalid)).toThrow()
})

it('shows partial results on the website and imports new metadata immediately after the existing user confirmation', async () => {
  window.history.replaceState(null, '', '/extension-import#extension=' + extension + '&transfer=12345678-1234-1234-1234-123456789abc')
  vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn((_id: string, message: any, callback: any) => callback(message.type === 'result' ? { ok: true } : { ok: true, courses: [captured(239), captured(240)], syncAll: summary })) } })
  render(<MemoryRouter initialEntries={['/extension-import']}><App /></MemoryRouter>)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: i18n.t('extensionImport.review') }))
  await screen.findByText(/Discovered: 3 · Processed: 3 · Successful: 2 · Failed: 1/)
  expect(screen.getByText(/Course 241: Restricted access/)).toBeTruthy()
  expect(readBrowserCourses(localStorage).snapshot.records).toHaveLength(0)
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: i18n.t('extensionImport.confirm') }))
  await waitFor(() => expect(readBrowserCourses(localStorage).snapshot.records).toHaveLength(2))
  const nav = screen.getAllByRole('link', { name: /My courses/i })[0]
  await user.click(nav)
  expect(await screen.findByRole('heading', { name: 'Course 239' })).toBeTruthy()
})

it('shows an empty overview honestly and never creates navigation tabs', async () => {
  const { chrome, call } = await worker()
  chrome.scripting.executeScript.mockImplementationOnce(async () => [{ result: { error: 'noCards' } }])
  expect(await call({ type: 'syncAllStart' })).toMatchObject({ ok: false, error: 'syncAllNoCourses' })
  expect(chrome.tabs.create).not.toHaveBeenCalled()
})

it('does not allow request payloads to add arbitrary courses to the discovered allowlist', async () => {
  const { chrome, call, control } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  await control('syncAllNext', { url: record(999).url, courseId: '999' })
  expect(chrome.tabs.create.mock.calls[1][0].url).toBe(record(239).url)
})

it('rejects demo records in the real-course merger and preserves unrelated settings', () => {
  localStorage.setItem('demo-catalog-unchanged', 'existing-demo-data')
  expect(() => importBrowserCourses([{ ...captured(239), source: 'unitbv-demo' }], localStorage, { allowNewSynchronized: true })).toThrow()
  expect(localStorage.getItem('demo-catalog-unchanged')).toBe('existing-demo-data')
})

it('times out discovery without opening course tabs or leaving timers', async () => {
  vi.useFakeTimers()
  const { chrome, call } = await worker()
  chrome.scripting.executeScript.mockImplementationOnce(() => new Promise(() => {}))
  const start = call({ type: 'syncAllStart' })
  await vi.advanceTimersByTimeAsync(10_001)
  expect(await start).toMatchObject({ ok: false, error: 'syncAllTimeout' })
  expect(chrome.tabs.create).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

it('removes a late-created temporary tab after cancellation', async () => {
  const { chrome, data, call, control } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  let complete: (tab: any) => void = () => {}
  chrome.tabs.create.mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
  const pending = control('syncAllNext')
  await waitFor(() => expect(data.syncAllJob.state).toBe('processing'))
  await control('syncAllCancel'); await pending
  complete({ id: 99, url: record(239).url, status: 'complete' })
  await waitFor(() => expect(chrome.tabs.remove).toHaveBeenCalledWith(99))
})

it.each(['ro', 'en'])('runs the dedicated progress page only after Start and renders safe translated progress in %s', async language => {
  vi.resetModules()
  document.body.innerHTML = readFileSync('extension/sync-all.html', 'utf8').match(/<body>([\s\S]*?)<\/body>/)![1]
  const prepared = { id: 'job', state: 'prepared', sequence: 0, discovered: 2, processed: 0, successful: 0, failed: 0, failures: [], skippedCards: 0, skippedActivities: 0, courses: [{ title: '<img src=x onerror=alert(1)>', url: record(239).url }] }
  const done = { ...prepared, sequence: 2, state: 'completed', processed: 2, successful: 1, failed: 1, failures: [{ ...record(240), error: 'syncAllRestricted' }] }
  const send = vi.fn(async (message: any) => ({ ok: true, ...(message.type === 'syncAllImport' ? { opened: true } : { job: message.type === 'syncAllNext' ? done : prepared }) }))
  vi.stubGlobal('chrome', { runtime: { sendMessage: send }, storage: { local: { get: vi.fn(async () => ({ language })), set: vi.fn(async () => {}) } } })
  await import('../extension/sync-all.js')
  expect(send.mock.calls.map(([message]) => message.type)).toEqual(['syncAllState'])
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: language === 'ro' ? 'Începe sincronizarea' : 'Start synchronization' }))
  await waitFor(() => expect(document.getElementById('counts')!.textContent).toContain(language === 'ro' ? 'Reușite: 1 · Eșuate: 1' : 'Successful: 1 · Failed: 1'))
  await user.click(screen.getByRole('button', { name: language === 'ro' ? 'Verifică rezultatele în Academic Hub' : 'Review results in Academic Hub' }))
  await waitFor(() => expect(send).toHaveBeenCalledWith({ type: 'syncAllImport', id: 'job', origin: 'http://localhost:5173' }))
})

it('handles metadata capacity limits explicitly without silently truncating a course', async () => {
  const { chrome, data, call, control } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  Object.assign(chrome.storage.session, { QUOTA_BYTES: 100 })
  expect(await control('syncAllNext')).toMatchObject({ job: { successful: 0, failed: 1, failures: [{ error: 'syncAllLimit' }] } })
  expect(data.syncAllJob.results).toEqual([])
  expect(chrome.tabs.remove).toHaveBeenCalledWith(11)
})

it('reports extension storage errors without leaking a newly created controller tab', async () => {
  const { chrome, call } = await worker([record(239)])
  chrome.storage.session.set.mockRejectedValueOnce(new Error('Quota'))
  expect(await call({ type: 'syncAllStart' })).toMatchObject({ ok: false, error: 'syncAllStorage' })
  expect(chrome.tabs.remove).toHaveBeenCalledWith(10)
})

it('blocks new extension downloads while the explicit metadata job owns the temporary course tab', async () => {
  const { call, chrome } = await worker([record(239)])
  await call({ type: 'syncAllStart' })
  expect(await call({ type: 'documentStart', resource: { type: 'file', url: 'https://elearning.unitbv.ro/mod/resource/view.php?id=339' } })).toMatchObject({ ok: false, error: 'documentBusy' })
  expect(chrome.scripting.executeScript).toHaveBeenCalledTimes(2)
})

it('observes an already in-flight step after progress-page refresh without starting another course', async () => {
  vi.resetModules(); vi.useFakeTimers()
  document.body.innerHTML = readFileSync('extension/sync-all.html', 'utf8').match(/<body>([\s\S]*?)<\/body>/)![1]
  const job = { id: 'job', state: 'processing', sequence: 1, discovered: 2, processed: 0, successful: 0, failed: 0, failures: [], courses: [], skippedCards: 0, skippedActivities: 0 }
  const send = vi.fn().mockResolvedValueOnce({ ok: true, job }).mockResolvedValue({ ok: true, job: { ...job, state: 'running', sequence: 2, processed: 1, successful: 1 } })
  vi.stubGlobal('chrome', { runtime: { sendMessage: send }, storage: { local: { get: vi.fn(async () => ({})), set: vi.fn() } } })
  await import('../extension/sync-all.js')
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'syncAllState' })
  await vi.advanceTimersByTimeAsync(751)
  expect(send.mock.calls.map(([message]) => message.type)).toEqual(['syncAllState', 'syncAllState'])
  expect(vi.getTimerCount()).toBe(0)
})

it('rejects mismatched course counts or overlapping failed/successful records at the existing bridge boundary', async () => {
  const { requestExtensionCourseReview } = await import('../src/providers/extensionBridge')
  const transfer = { extension, code: '12345678-1234-1234-1234-123456789abc' }
  vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn((_id: string, _message: any, callback: any) => callback({ ok: true, courses: [captured(239)], syncAll: summary })) } })
  await expect(requestExtensionCourseReview(transfer, 'review')).rejects.toHaveProperty('key', 'extensionImport.invalidResponse')
  vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn((_id: string, _message: any, callback: any) => callback({ ok: true, courses: [captured(241), captured(239)], syncAll: summary })) } })
  await expect(requestExtensionCourseReview(transfer, 'review')).rejects.toHaveProperty('key', 'extensionImport.invalidResponse')
})

it('preserves earlier course captures after a later metadata-storage failure', async () => {
  const { chrome, data, call, control } = await worker()
  await call({ type: 'syncAllStart' }); await control('syncAllNext')
  const first = structuredClone(data.syncAllJob.results[0]), original = chrome.storage.session.set.getMockImplementation()!
  chrome.storage.session.set.mockImplementation(async (values: any) => {
    if (values.syncAllJob?.results.length > 1) throw new Error('Quota')
    return original(values)
  })
  expect(await control('syncAllNext')).toMatchObject({ job: { state: 'completed', successful: 1, failed: 1, failures: [{ error: 'syncAllStorage' }] } })
  expect(data.syncAllJob.results).toEqual([first])
})

it('reopens cancelled partial results from the popup without revisiting any course', async () => {
  const { chrome, data, call, control } = await worker()
  await call({ type: 'syncAllStart' }); await control('syncAllNext')
  await chrome.tabs.remove(data.syncAllJob.controllerTabId)
  await waitFor(() => expect(data.syncAllJob.state).toBe('cancelled'))
  expect(await call({ type: 'state' })).toHaveProperty('syncAllAvailable', true)
  const before = chrome.scripting.executeScript.mock.calls.length
  expect(await call({ type: 'syncAllOpen' })).toMatchObject({ ok: true, opened: true })
  expect(await control('syncAllState')).toMatchObject({ job: { state: 'cancelled', successful: 1 } })
  expect(chrome.scripting.executeScript.mock.calls.length).toBe(before)
  expect(await control('syncAllImport', { origin: 'http://localhost:5173' })).toHaveProperty('ok', true)
})

it('identifies discovery membership exclusions and visible IDs that the parser could not name', async () => {
  const { chrome, call } = await worker()
  chrome.scripting.executeScript.mockImplementationOnce(async () => [{ result: { courses: records } }]).mockImplementationOnce(async () => [{ result: [record(239).url, record(242).url] }])
  expect(await call({ type: 'syncAllStart' })).toMatchObject({ job: { discovered: 1, discovery: { parsed: 2, enrolledLinks: 2, excludedIds: ['240'], unparsedIds: ['242'] } } })
})
it.each(['navigation', 'extraction', 'validation'])('reports the actual %s failure stage for ASD without fabricating success', async stage => {
  const { chrome, data, call, control } = await worker([{ ...record(239), title: 'ASD – IE 2' }])
  await call({ type: 'syncAllStart' })
  if (stage === 'navigation') chrome.tabs.get.mockImplementationOnce(async () => ({ id: 11, url: 'https://elearning.unitbv.ro/login/index.php', status: 'complete' }))
  else chrome.scripting.executeScript.mockImplementationOnce(async () => [{ result: stage === 'extraction' ? { error: 'missingCourseTitle', reason: 'missing_course_title', diagnostics: { courseId: '239', headingExists: false } } : { courses: [{ ...captured(239), sections: [{ ...captured(239).sections[0], title: '' }] }] } }])
  expect(await control('syncAllNext')).toMatchObject({ job: { failed: 1, successful: 0 } })
  expect(data.syncAllJob.failures[0]).toMatchObject({ title: 'ASD – IE 2', stage })
  if (stage === 'validation') expect(data.syncAllJob.failures[0].diagnostics).toMatchObject({ reason: 'section_title', field: 'courses.sections[0].title' })
})
it('waits for reused-tab navigation when Chrome briefly reports the previous completed course', async () => {
  const { chrome, call, control } = await worker()
  await call({ type: 'syncAllStart' }); await control('syncAllNext')
  chrome.tabs.get.mockImplementationOnce(async () => ({ id: 11, url: record(239).url, status: 'complete' }))
  vi.useFakeTimers()
  const pending = control('syncAllNext')
  await vi.advanceTimersByTimeAsync(500)
  expect(await pending).toMatchObject({ job: { successful: 2, failed: 0, state: 'completed' } })
})

it('carries the ASD Page through bulk capture, review and idempotent website import without downloading it', async () => {
  const { chrome, data, call, control } = await worker([{ ...record(239), title: 'ASD - IE 2' }])
  await call({ type: 'syncAllStart' })
  const asd = { ...record(239), title: 'ASD - IE 2', sections: [{ id: 'id:44', title: 'General', position: 0, activities: [
    { title: 'Anunțuri', type: 'announcement', url: 'https://elearning.unitbv.ro/mod/forum/view.php?id=100' },
    { title: 'Teme proiect', type: 'page', url: 'https://elearning.unitbv.ro/mod/page/view.php?id=28673' },
  ] }] }
  chrome.scripting.executeScript.mockImplementationOnce(async () => [{ result: { courses: [asd], skipped: 0 } }])
  expect(await control('syncAllNext')).toMatchObject({ job: { successful: 1, failed: 0, state: 'completed' } })
  await control('syncAllImport', { origin: 'http://localhost:5173' })
  expect(data.transfer.courses[0].sections[0].activities[1]).toMatchObject({ type: 'page', moodleId: 28673 })
  importBrowserCourses(data.transfer.courses, localStorage, { allowNewSynchronized: true })
  importBrowserCourses(data.transfer.courses, localStorage, { allowNewSynchronized: true })
  expect(readBrowserCourses(localStorage).snapshot.records[0].sections![0].activities).toHaveLength(2)
  expect(chrome.scripting.executeScript.mock.calls.filter(([options]) => options.func?.name === 'downloadInPage')).toHaveLength(0)
})

const folderUrl = 'https://elearning.unitbv.ro/mod/folder/view.php?id=28031'
const folderFile = { title: 'Finance PDF.pdf', type: 'file', url: 'https://elearning.unitbv.ro/pluginfile.php/100/mod_folder/content/0/Finance.pdf', parentFolderUrl: folderUrl, extension: 'pdf' }
const folderCourse = { ...captured(239), sections: [{ ...captured(239).sections[0], activities: [...captured(239).sections[0].activities, { title: 'Materiale Seminar Finante - IE', type: 'folder', url: folderUrl }] }] }
async function unifiedWorker(folderResult: any = { files: [folderFile], skipped: 0 }) {
  const value = await worker([record(239), record(240)])
  const original = value.chrome.scripting.executeScript.getMockImplementation()!
  value.chrome.scripting.executeScript.mockImplementation(async (options: any) => options.func?.name === 'inspectFolderPage' ? [{ result: folderResult }] : options.files?.[0] === 'course-page.js' && new URL(value.tabs.get(options.target.tabId).url).searchParams.get('id') === '239' ? [{ result: { courses: [folderCourse], skipped: 0 } }] : original(options))
  return value
}
it('unifies course and folder metadata visits sequentially with a one-use click ticket and existing confirmed transfer', async () => {
  const { chrome, data, call, control } = await unifiedWorker()
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' })
  expect(data.syncAllJob.autoRunRequested).toBe(true)
  const replies = await Promise.all([control('syncAllState'), control('syncAllState')])
  expect(replies.filter(reply => reply.autoRun)).toHaveLength(1)
  expect(await control('syncAllState')).not.toHaveProperty('autoRun')
  expect(await control('syncAllNext')).toMatchObject({ job: { processed: 1, folders: { discovered: 1, processed: 0 }, state: 'running' } })
  expect(await control('syncAllNext')).toMatchObject({ job: { processed: 1, folders: { successful: 1, processed: 1 }, state: 'running' } })
  expect(await control('syncAllNext')).toMatchObject({ job: { processed: 2, successful: 2, state: 'completed' } })
  expect(data.syncAllJob.results[0].sections[0].activities).toContainEqual(folderFile)
  expect(chrome.tabs.update.mock.calls.some(([, options]) => options.url === folderUrl)).toBe(true)
  expect(chrome.scripting.executeScript.mock.calls.filter(([options]) => options.func?.name === 'downloadInPage')).toHaveLength(0)
  expect(localStorage.getItem('academic-hub-browser-courses-v1')).toBeNull()
  await control('syncAllImport', { origin: 'http://localhost:5173' })
  expect(data.transfer.reviewed).not.toBe(true)
  expect(data.transfer.syncAll.folders).toMatchObject({ successful: 1, failed: 0 })
})
it.each(['folderEmpty', 'folderUnsupported'])('reports %s as a folder failure, preserves course successes and continues to the next course', async error => {
  const { data, call, control } = await unifiedWorker({ error })
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' })
  await control('syncAllNext'); await control('syncAllNext')
  expect(await control('syncAllNext')).toMatchObject({ job: { successful: 2, failed: 0, state: 'completed', folders: { discovered: 1, processed: 1, successful: 0, failed: 1, failures: [{ folderUrl, error }] } } })
  await control('syncAllImport', { origin: 'http://localhost:5173' })
  expect(data.transfer.syncAll.folders.failures[0].error).toBe(error)
  importBrowserCourses(data.transfer.courses, localStorage, { allowNewSynchronized: true })
  expect(readBrowserCourses(localStorage).snapshot.records).toHaveLength(2)
})
it('cancels an in-flight folder scan from the own popup without importing late metadata or affecting other tabs', async () => {
  const { chrome, data, tabs, call, control } = await unifiedWorker()
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' }); await control('syncAllNext')
  let resolve: (value: any) => void = () => {}
  chrome.scripting.executeScript.mockImplementationOnce(async () => new Promise(done => { resolve = done }))
  const pending = control('syncAllNext')
  await waitFor(() => expect(data.syncAllJob.state).toBe('processing'))
  await waitFor(() => expect(chrome.scripting.executeScript).toHaveBeenCalledWith(expect.objectContaining({ func: expect.any(Function), args: [folderUrl] })))
  const cancelled = await call({ type: 'syncAllPopupCancel', id: data.syncAllJob.id })
  expect(cancelled).toMatchObject({ job: { state: 'cancelled' } })
  resolve([{ result: { files: [folderFile] } }]); await pending
  expect(data.syncAllJob.results[0].sections[0].activities.some((item: any) => item.url === folderFile.url)).toBe(false)
  expect(tabs.has(1)).toBe(true)
})
it('runs a fresh unified progress controller automatically and prepares review, while reload does not replay it', async () => {
  vi.resetModules(); document.body.innerHTML = readFileSync('extension/sync-all.html', 'utf8').match(/<body>([\s\S]*?)<\/body>/)![1]
  const prepared = { id: 'job', unified: true, origin: 'http://localhost:5173', state: 'prepared', sequence: 0, discovered: 1, processed: 0, successful: 0, failed: 0, failures: [], skippedCards: 0, skippedActivities: 0, courses: [] }
  const done = { ...prepared, state: 'completed', sequence: 1, processed: 1, successful: 1 }
  const send = vi.fn(async ({ type }: { type: string }) => type === 'syncAllState' ? { ok: true, job: prepared, autoRun: true } : type === 'syncAllNext' ? { ok: true, job: done } : { ok: true, opened: true })
  vi.stubGlobal('chrome', { runtime: { sendMessage: send }, storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } } })
  await import('../extension/sync-all.js')
  await waitFor(() => expect(send.mock.calls.map(([message]) => message.type)).toEqual(['syncAllState', 'syncAllNext', 'syncAllImport']))
  window.dispatchEvent(new Event('unload')); vi.resetModules(); send.mockClear(); send.mockResolvedValue({ ok: true, job: done } as any)
  await import('../extension/sync-all.js')
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'syncAllState' })
})
it('rejects unauthorized primary origins and popup cancellation senders', async () => {
  const { call, control, data, controller } = await unifiedWorker()
  expect(await call({ type: 'syncAllUnifiedStart', origin: 'https://evil.example' })).toMatchObject({ ok: false })
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' })
  expect(await call({ type: 'syncAllPopupCancel', id: data.syncAllJob.id }, controller())).toMatchObject({ ok: false })
  await control('syncAllCancel')
})

it('retains visible folder files but reports collapsed child folders as partial rather than complete', async () => {
  const { data, call, control } = await unifiedWorker({ files: [folderFile], requiresInteraction: true })
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' })
  await control('syncAllNext'); await control('syncAllNext'); await control('syncAllNext')
  expect(data.syncAllJob.folders).toMatchObject({ successful: 0, failed: 1, failures: [{ error: 'folderPartial' }] })
  expect(data.syncAllJob.results[0].sections[0].activities).toContainEqual(folderFile)
})
it('times out a folder independently, closes its owned tab and retains already captured courses', async () => {
  const { chrome, data, call, control } = await unifiedWorker()
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' }); await control('syncAllNext')
  chrome.scripting.executeScript.mockImplementationOnce(() => new Promise(() => {}))
  vi.useFakeTimers(); const pending = control('syncAllNext'); await vi.advanceTimersByTimeAsync(25_001)
  expect(await pending).toMatchObject({ job: { processed: 1, successful: 1, folders: { failed: 1, failures: [{ error: 'syncAllTimeout' }] } } })
  expect(data.syncAllJob.workerTabId).toBeNull(); expect(vi.getTimerCount()).toBe(0)
})
it('rejects a folder login redirect before injecting its reader and continues safely', async () => {
  const { chrome, data, call, control } = await unifiedWorker()
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' }); await control('syncAllNext')
  chrome.tabs.get.mockImplementationOnce(async () => ({ id: 11, status: 'complete', url: 'https://elearning.unitbv.ro/login/index.php' }))
  await control('syncAllNext')
  expect(data.syncAllJob.folders.failures[0].error).toBe('syncAllRestricted')
  expect(chrome.scripting.executeScript.mock.calls.some(([options]) => options.func?.name === 'inspectFolderPage')).toBe(false)
  expect(await control('syncAllNext')).toMatchObject({ job: { successful: 2, state: 'completed' } })
})
it('unified repeated imports preserve existing file bytes, assignment drafts and favorites', async () => {
  const { data, call, control } = await unifiedWorker()
  importBrowserCourses([folderCourse], localStorage, { allowNewSynchronized: true })
  const key = 'unitbv-browser:unitbv-visible-239'
  const blob = new Blob(['cached'])
  await storeDocuments([{ metadata: { id: 'cached-folder-file', courseKey: key, origin: 'unitbv', resourceId: folderFile.url, sourceSectionId: 'id:1', sourceSectionTitle: 'General', name: 'Finance.pdf', size: blob.size, mime: 'application/pdf', section: 'general', createdAt: '2026-01-01' }, blob }])
  const identity = assignmentIdentity(record(239).url, { type: 'assignment', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=439' })
  await saveAssignmentDraft(identity, await stageAssignmentFiles([], [new File(['private draft'], 'work.txt', { type: 'text/plain' })]), 0)
  localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify({ version: 1, favorites: [key], sort: 'desc' }))
  const preferences = localStorage.getItem(CATALOG_STORAGE_KEY)
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' }); await control('syncAllNext'); await control('syncAllNext'); await control('syncAllNext'); await control('syncAllImport', { origin: 'http://localhost:5173' })
  importBrowserCourses(data.transfer.courses, localStorage, { allowNewSynchronized: true }); importBrowserCourses(data.transfer.courses, localStorage, { allowNewSynchronized: true })
  expect(readBrowserCourses(localStorage).snapshot.records[0].sections![0].activities.filter(item => item.url === folderFile.url)).toHaveLength(1)
  expect(await (await getDocumentBlob('cached-folder-file'))!.text()).toBe('cached')
  expect(await (await loadAssignmentDraft(identity))!.files[0].blob.text()).toBe('private draft')
  expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(preferences)
})

it('does not auto-start an expired click ticket or a progress page reopened through View results', async () => {
  const { data, call, control } = await unifiedWorker()
  await call({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' })
  data.syncAllJob.startedAt = Date.now() - 60001
  expect(await control('syncAllState')).not.toHaveProperty('autoRun')
  data.syncAllJob.autoRunRequested = true
  await call({ type: 'syncAllOpen' })
  expect(await control('syncAllState')).not.toHaveProperty('autoRun')
  await control('syncAllCancel')
})
it('validates folder summary counts, source origins and duplicate identities instead of claiming success', () => {
  const folder = { discovered: 1, processed: 1, successful: 0, failed: 1, failures: [{ courseUrl: record(239).url, folderUrl, title: 'Folder', error: 'folderUnsupported' }] }
  expect(syncAllSummary({ ...summary, folders: folder }).folders).toEqual(folder)
  for (const folders of [{ ...folder, processed: 2 }, { ...folder, failures: [] }, { ...folder, failures: [{ ...folder.failures[0], folderUrl: 'https://evil.example/mod/folder/view.php?id=28031' }] }, { discovered: 0, processed: 1, successful: 1, failed: 0, failures: [] }]) expect(() => syncAllSummary({ ...summary, folders })).toThrow()
})

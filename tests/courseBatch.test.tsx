// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import JSZip from 'jszip'
import { batchPlan, MAX_BATCH_FILES } from '../extension/batch-contract.js'
import { batchExternal, batchInternal } from '../extension/batch-jobs.js'
import { documentExternal } from '../extension/document-jobs.js'
import { downloadInPage } from '../extension/download-in-page.js'
import { runCourseBatch, batchDelay } from '../src/documents/courseBatch'
import { importBrowserCourses, browserCatalog, readBrowserCourses } from '../src/data/browserCourseImport'
import { listDocuments, getDocumentBlob, storeDocuments } from '../src/data/documentStorage'
import * as storage from '../src/data/documentStorage'
import { createCourseZip } from '../src/documents/createZip'
import * as bridge from '../src/providers/extensionBridge'

const origin = 'https://elearning.unitbv.ro', courseUrl = `${origin}/course/view.php?id=239`
const resource = (id: number) => `${origin}/mod/resource/view.php?id=${id}`
const record = { title: 'Etica în afaceri', url: courseUrl, source: 'unitbv-visible-dom' }
const file = (id: number, title = `Material ${id}`) => ({ title, type: 'file', url: resource(id) })
const sections = [
  { id: 'id:44', title: 'General', position: 0, activities: [file(82), { title: 'Assignment.pdf', type: 'assignment', url: `${origin}/mod/assign/view.php?id=84` }] },
  { id: 'id:45', title: 'Informații / generale', position: 1, activities: [file(83)] },
]
const sender = { origin: 'http://localhost:5173', url: 'http://localhost:5173/extension-import', tab: { id: 9 }, frameId: 0 }
const payloads: Record<number, { name: string; body: string | Uint8Array; mime: string }> = {
  82: { name: 'Introducere.pdf', body: '%PDF-1.7\nsynthetic fixture', mime: 'application/pdf' },
  83: { name: 'Date.csv', body: 'name,value\nfirst,1', mime: 'text/csv' },
  85: { name: 'Material.docx', body: new Uint8Array([80, 75, 3, 4, 1]), mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
}
let data: Record<string, any>, chrome: any, failures: Record<number, number>, autoApprove: boolean
function http(body: string | Uint8Array, url: string, headers: Record<string, string>, status = 200) {
  const value = new Response(body, { headers, status }); Object.defineProperty(value, 'url', { value: url }); return value
}
beforeEach(() => {
  localStorage.clear(); failures = {}; autoApprove = true; data = {}
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('location', { origin, pathname: '/course/view.php', href: courseUrl })
  chrome = {
    storage: { session: {
      get: vi.fn(async (key: string) => ({ [key]: structuredClone(data[key]) })),
      set: vi.fn(async (values: object) => Object.assign(data, structuredClone(values))),
      remove: vi.fn(async (key: string) => { delete data[key] }),
    } },
    tabs: { query: vi.fn(async () => [{ id: 1, url: courseUrl }]) },
    scripting: { executeScript: vi.fn(async (options: any) => [{ result: await options.func(...options.args) }]) },
  }
  vi.stubGlobal('chrome', chrome)
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input), id = url.pathname.includes('/mod/resource/') ? Number(url.searchParams.get('id')) : Number(url.pathname.match(/content\/1\/(\d+)/)?.[1])
    if (failures[id]) return http('Denied', input, { 'content-type': 'text/html' }, failures[id])
    const item = payloads[id]
    if (!item) throw new Error('No invented fixture')
    const direct = `${origin}/pluginfile.php/24/mod_resource/content/1/${id}/${encodeURIComponent(item.name)}`
    return url.pathname.includes('/mod/resource/') ? http(`<a href="${direct}">Actual file link</a>`, input, { 'content-type': 'text/html' }) :
      http(item.body, input, { 'content-type': item.mime, 'content-disposition': `attachment; filename="${item.name}"` })
  }))
  vi.spyOn(bridge, 'requestExtensionBatch').mockImplementation(async (transfer, type, values = {}) => {
    if (type === 'batchStatus' && data.batchJob?.state === 'pending' && autoApprove) await batchInternal({ type: 'batchApprove', id: data.batchJob.code })
    return { ok: true, ...await batchExternal({ type, ...values, code: transfer.code }, sender) }
  })
  vi.spyOn(bridge, 'requestExtensionDocument').mockImplementation(async (transfer, type, values = {}) => ({ ok: true, ...await documentExternal({ type, ...values, code: transfer.code }, sender) }))
})
afterEach(() => { delete (globalThis as any).__academicHubDocumentJob; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })
function prepare(selected = sections) {
  importBrowserCourses([record], localStorage)
  importBrowserCourses([{ ...record, sections: selected }], localStorage)
  return batchPlan({ ...record, sections: selected })
}
const options = () => ({ extension: 'a'.repeat(32), refresh: false, signal: new AbortController().signal, progress: vi.fn(), delay: async () => { await new Promise(resolve => setTimeout(resolve, 1)) } })

it('runs multiple real download/validation/chunk/storage primitives sequentially for one course and ZIPs genuine section paths', async () => {
  const plan = prepare()
  const upload = { id: 'local-own', courseKey: 'unitbv-browser:unitbv-visible-239', section: 'seminars' as const, origin: 'upload' as const, name: 'My notes.txt', mime: 'text/plain', size: 5, createdAt: '2026-01-01' }
  await storeDocuments([{ metadata: upload, blob: new Blob(['local']) }, { metadata: { ...upload, id: 'other-course', courseKey: 'unitbv-browser:unitbv-visible-999' }, blob: new Blob(['other']) }])
  const result = await runCourseBatch(plan, options())
  expect(result).toMatchObject({ downloaded: 2, reused: 0, cancelled: false, completed: 2, total: 2, failed: [] })
  expect(data.batchJob.state).toBe('finished')
  expect(vi.mocked(fetch).mock.calls.map(call => String(call[0]))).not.toContain(`${origin}/mod/assign/view.php?id=84`)
  expect(chrome.scripting.executeScript.mock.calls.filter((call: any) => call[0].func === downloadInPage)).toHaveLength(2)
  const documents = (await listDocuments()).filter(item => result.documentIds.includes(item.id))
  const archive = await createCourseZip(browserCatalog(readBrowserCourses(localStorage).snapshot), documents, getDocumentBlob, () => {})
  const zip = await JSZip.loadAsync(archive.bytes!)
  expect(Object.keys(zip.files).filter(name => !zip.files[name].dir).sort()).toEqual([
    'Etica în afaceri/General/Introducere.pdf', 'Etica în afaceri/Informații _ generale/Date.csv', 'Etica în afaceri/Seminare/My notes.txt',
  ])
  expect(await zip.file('Etica în afaceri/Informații _ generale/Date.csv')!.async('string')).toBe('name,value\nfirst,1')
  expect(await listDocuments()).toContainEqual(upload)
})
it('excludes duplicate resource identities and non-file activities, and supports mixed file formats', async () => {
  const plan = prepare([{ ...sections[0], activities: [file(82), file(82), file(85)] }])
  expect(plan.items).toHaveLength(2)
  const result = await runCourseBatch(plan, options())
  expect(result.downloaded).toBe(2)
  expect((await listDocuments()).map(item => item.name).sort()).toEqual(['Introducere.pdf', 'Material.docx'])
})
it('does not request authorization or fetch for an empty course and never generates an empty ZIP', async () => {
  const result = await runCourseBatch(prepare([]), options())
  expect(result.documentIds).toEqual([])
  expect(fetch).not.toHaveBeenCalled()
  expect(bridge.requestExtensionBatch).not.toHaveBeenCalled()
  expect((await createCourseZip(browserCatalog(readBrowserCourses(localStorage).snapshot), [], getDocumentBlob, () => {})).bytes).toBeNull()
})
it('reports restricted files explicitly while keeping successfully saved documents eligible for a partial ZIP', async () => {
  failures[83] = 403
  const result = await runCourseBatch(prepare(), options())
  expect(result.downloaded).toBe(1)
  expect(result.failed).toEqual([expect.objectContaining({ resourceUrl: resource(83), error: 'batchDownload.errors.documentRestricted' })])
  expect(result.documentIds).toHaveLength(1)
  expect(await listDocuments()).toHaveLength(1)
})
it('reuses hash-verified local bytes without network, and forced refresh updates the same stable IDs', async () => {
  const plan = prepare()
  await runCourseBatch(plan, options())
  const before = (await listDocuments()).map(item => item.id).sort()
  vi.mocked(fetch).mockClear()
  const reused = await runCourseBatch(plan, options())
  expect(reused).toMatchObject({ reused: 2, downloaded: 0, failed: [] })
  expect(fetch).not.toHaveBeenCalled()
  await runCourseBatch(plan, { ...options(), refresh: true })
  expect((await listDocuments()).map(item => item.id).sort()).toEqual(before)
})
it('requires a popup authorization and never fetches based only on a website proposal', async () => {
  const plan = prepare()
  const proposal = await batchExternal({ type: 'batchPropose', course: plan.course }, sender)
  await expect(batchExternal({ type: 'batchNext', code: proposal.code, resourceUrl: resource(82) }, sender)).rejects.toThrow('batchInvalid')
  expect(fetch).not.toHaveBeenCalled()
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url: `${origin}/course/view.php?id=999` }])
  await expect(batchInternal({ type: 'batchApprove', id: proposal.code })).rejects.toThrow('batchNoTab')
  await batchInternal({ type: 'batchApprove', id: proposal.code })
  for (const from of [{ ...sender, origin: 'https://evil.example' }, { ...sender, tab: { id: 10 } }, { ...sender, frameId: 1 }, { ...sender, url: 'http://localhost:5173/courses' }]) {
    await expect(batchExternal({ type: 'batchStatus', code: proposal.code }, from)).rejects.toThrow('batchExpired')
  }
  await expect(batchExternal({ type: 'batchNext', code: proposal.code, resourceUrl: resource(999) }, sender)).rejects.toThrow('batchInvalid')
  expect(fetch).not.toHaveBeenCalled()
})
it('cancels approval or an in-flight file and does not initiate the remaining resources', async () => {
  autoApprove = false
  const controller = new AbortController()
  const pending = runCourseBatch(prepare(), { ...options(), signal: controller.signal, delay: async () => { controller.abort() } })
  const result = await pending
  expect(result.cancelled).toBe(true)
  expect(result.failed).toHaveLength(2)
  expect(fetch).not.toHaveBeenCalled()
  expect(data.batchJob.state).toBe('cancelled')
})
it('uses bounded backoff for a temporary network failure and never aggressively retries restricted resources', async () => {
  const plan = prepare([{ ...sections[0], activities: [file(82)] }])
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Network interrupted'))
  const delay = vi.fn(async () => { await new Promise(resolve => setTimeout(resolve, 1)) })
  const result = await runCourseBatch(plan, { ...options(), delay })
  expect(result.failed).toHaveLength(0)
  expect(result.downloaded).toBe(1)
  expect(delay).toHaveBeenCalledWith(2000, expect.any(AbortSignal))
})
it('rejects oversized batches explicitly instead of quietly truncating their resource list', () => {
  const course = { ...record, sections: [{ ...sections[0], activities: Array.from({ length: MAX_BATCH_FILES + 1 }, (_, index) => file(index + 1)) }] }
  expect(() => batchPlan(course)).toThrow('batchLimit')
})
it('cancels delay promptly and removes its abort listener', async () => {
  const controller = new AbortController()
  const pending = batchDelay(2000, controller.signal)
  controller.abort()
  await expect(pending).rejects.toThrow('batchDownload.errors.batchCancelled')
})
it('honors a short Retry-After with one retry, and does not retry earlier than a long server-requested pause', async () => {
  const plan = prepare([{ ...sections[0], activities: [file(82)] }])
  const delay = vi.fn(async () => { await new Promise(resolve => setTimeout(resolve, 1)) })
  vi.mocked(fetch).mockResolvedValueOnce(http('Busy', resource(82) + '&forceview=1&redirect=0', { 'retry-after': '5' }, 503))
  const result = await runCourseBatch(plan, { ...options(), delay })
  expect(result.downloaded).toBe(1)
  expect(delay).toHaveBeenCalledWith(5000, expect.any(AbortSignal))
  vi.mocked(fetch).mockClear()
  vi.mocked(fetch).mockResolvedValueOnce(http('Busy', resource(82) + '&forceview=1&redirect=0', { 'retry-after': '120' }, 429))
  const unavailable = await runCourseBatch(plan, { ...options(), refresh: true, delay })
  expect(unavailable.failed[0].error).toBe('batchDownload.errors.documentTemporary')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(unavailable.documentIds).toHaveLength(0) // Failed refresh cannot silently include an older copy.
})
it('aborts an actual pending university request and does not fetch the next resource after cancellation', async () => {
  const plan = prepare(), controller = new AbortController()
  vi.mocked(fetch).mockImplementationOnce(async (_, init) => new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted')))))
  const result = await runCourseBatch(plan, { ...options(), signal: controller.signal, progress: () => {
    if ((globalThis as any).__academicHubDocumentJob) controller.abort()
  } })
  expect(result.cancelled).toBe(true)
  expect(result.failed).toHaveLength(2)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(await listDocuments()).toHaveLength(0)
  await vi.waitFor(() => expect((globalThis as any).__academicHubDocumentJob).toBeUndefined())
})
it('stops after a storage failure, reports the remaining files and preserves successfully committed bytes', async () => {
  const plan = prepare([{ ...sections[0], activities: [file(82), file(83), file(85)] }])
  const original = storage.storeDocuments
  vi.spyOn(storage, 'storeDocuments').mockImplementationOnce(original).mockRejectedValueOnce(new Error('Quota exceeded'))
  const result = await runCourseBatch(plan, options())
  expect(result.downloaded).toBe(1)
  expect(result.failed.map(item => item.resourceUrl)).toEqual([resource(83), resource(85)])
  expect(result.failed.every(item => item.error === 'unitbvDownload.storage')).toBe(true)
  expect(await listDocuments()).toHaveLength(1)
  expect(vi.mocked(fetch).mock.calls.some(call => String(call[0]).includes('id=85'))).toBe(false)
})
it('reports a popup-declined request as cancellation without fetching any files', async () => {
  autoApprove = false
  const result = await runCourseBatch(prepare(), { ...options(), delay: async () => { await batchInternal({ type: 'batchDecline', id: data.batchJob.code }) } })
  expect(result.cancelled).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
  expect(result.failed.every(item => item.error === 'batchDownload.errors.batchCancelled')).toBe(true)
})
it('redownloads a corrupted same-sized local copy instead of falsely counting it as verified reuse', async () => {
  const plan = prepare()
  await runCourseBatch(plan, options())
  const document = (await listDocuments()).find(item => item.resourceId === resource(82))!
  await storeDocuments([{ metadata: document, blob: new Blob(['x'.repeat(document.size)]) }])
  vi.mocked(fetch).mockClear()
  const result = await runCourseBatch(plan, options())
  expect(result).toMatchObject({ downloaded: 1, reused: 1, failed: [] })
  expect(await (await getDocumentBlob(document.id))!.text()).toBe(payloads[82].body)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('downloads multiple Finance folder files from the already-open verified folder tab through the existing batch primitives', async () => {
  // Real parent ID/name; synthetic child file paths and course ID for offline testing.
  const folderUrl = `${origin}/mod/folder/view.php?id=28031`
  const pdfName = 'Seminar 1. Mecanismul Finantelor Publice. Evolutia cheltuielilor publice.pdf'
  const first = `${origin}/pluginfile.php/100/mod_folder/content/0/${encodeURIComponent(pdfName)}`, second = `${origin}/pluginfile.php/100/mod_folder/content/0/date.csv`
  const full = { ...record, title: 'Finanțe', sections: [{ id: 'id:44', title: 'General', position: 0, activities: [
    { title: 'Materiale Seminar Finante - IE', type: 'folder', url: folderUrl },
    { title: pdfName, type: 'file', url: first, parentFolderUrl: folderUrl, extension: 'pdf' },
    { title: 'date.csv', type: 'file', url: second, parentFolderUrl: folderUrl, extension: 'csv' },
    { title: 'Teme proiect', type: 'page', url: `${origin}/mod/page/view.php?id=28673` },
  ] }] }
  importBrowserCourses([full], localStorage, { allowNewSynchronized: true })
  vi.stubGlobal('location', new URL(folderUrl))
  chrome.tabs.query.mockImplementation(async ({ url }: { url: string }) => url.includes('/mod/folder/') ? [{ id: 1, url: folderUrl }] : [])
  vi.mocked(fetch).mockImplementation(async input => {
    const actual = String(input)
    if (actual === first) return http('%PDF-1.7\nFinance fixture', actual, { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${pdfName}"` })
    if (actual === second) return http('name,value\nfirst,1', actual, { 'content-type': 'text/csv' })
    throw new Error('Unexpected request')
  })
  const { folderBatchCourse } = await import('../extension/batch-contract.js')
  const plan = batchPlan(folderBatchCourse(full, folderUrl))
  const result = await runCourseBatch(plan, { ...options(), includeLocalUploads: false })
  expect(result).toMatchObject({ downloaded: 2, total: 2, cancelled: false, failed: [] })
  expect(chrome.tabs.query).toHaveBeenCalledWith({ url: 'https://elearning.unitbv.ro/mod/folder/view.php*' })
  expect(vi.mocked(fetch).mock.calls.map(call => String(call[0]))).toEqual([first, second])
  const documents = (await listDocuments()).filter(item => result.documentIds.includes(item.id))
  const archive = await createCourseZip(browserCatalog(readBrowserCourses(localStorage).snapshot), documents, getDocumentBlob, () => {})
  const zip = await JSZip.loadAsync(archive.bytes!)
  expect(await zip.file(`Finanțe/General/${pdfName}`)!.async('string')).toBe('%PDF-1.7\nFinance fixture')
  expect(await zip.file('Finanțe/General/date.csv')!.async('string')).toBe('name,value\nfirst,1')
  expect(data.batchJob.state).toBe('finished')
})

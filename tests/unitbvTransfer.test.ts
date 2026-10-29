import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { stagedFile } from '../extension/document-store.js'
import { documentExternal, documentInternal } from '../extension/document-jobs.js'
import { sha256 } from '../src/documents/unitbvDocuments'

const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239'
const resourceUrl = 'https://elearning.unitbv.ro/mod/resource/view.php?id=82'
const course = { title: 'Etica în afaceri', url: courseUrl, source: 'unitbv-visible-dom', sections: [{ id: 'id:44', title: 'General', position: 0, activities: [{ title: 'Introducere.pdf', type: 'file', url: resourceUrl }] }] }
const sender = { origin: 'http://localhost:5173', url: 'http://localhost:5173/extension-import', tab: { id: 9 }, frameId: 0 }
let data: Record<string, any>, chrome: any
beforeEach(() => {
  data = {}
  chrome = {
    runtime: { id: 'a'.repeat(32) },
    storage: { session: {
      get: vi.fn(async (key: string) => ({ [key]: structuredClone(data[key]) })),
      set: vi.fn(async (values: object) => Object.assign(data, structuredClone(values))),
      remove: vi.fn(async (key: string) => { delete data[key] }),
    } },
    tabs: { query: vi.fn(async () => [{ id: 1, url: courseUrl }]), create: vi.fn(async () => ({ id: 9 })) },
    scripting: { executeScript: vi.fn(async () => [{ result: null }]) },
  }
  vi.stubGlobal('chrome', chrome); vi.stubGlobal('crypto', webcrypto)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
async function prepared() {
  const blob = new Blob(['%PDF-test-file'], { type: 'application/pdf' })
  const manifest = { courseId: '239', courseUrl, resourceUrl, sectionId: 'id:44', sectionTitle: 'General', name: 'Introducere.pdf', mime: 'application/pdf', size: blob.size, sha256: await sha256(await blob.arrayBuffer()) }
  data.documentJob = { id: 'job', courseId: '239', courseUrl, resourceUrl, state: 'ready', manifest, expiresAt: Date.now() + 600000 }
  await stagedFile('job', { blob, expiresAt: data.documentJob.expiresAt })
  await documentInternal({ type: 'documentImport', jobId: 'job', origin: sender.origin })
  return { code: data.documentTransfer.code, manifest }
}
it('requires a user-created transfer, the bound local tab, exact origin/path and a non-expired capability', async () => {
  const { code } = await prepared()
  expect(chrome.tabs.create.mock.calls[0][0].url).not.toContain('Introducere')
  for (const invalid of [{ ...sender, tab: { id: 10 } }, { ...sender, frameId: 1 }, { ...sender, origin: 'http://localhost:9999' }, { ...sender, url: 'http://localhost:5173/settings' }]) {
    await expect(documentExternal({ type: 'documentReview', code }, invalid)).rejects.toThrow('documentExpired')
  }
  await expect(documentExternal({ type: 'documentReview', code: 'wrong' }, sender)).rejects.toThrow('documentExpired')
  expect(await documentExternal({ type: 'documentReview', code }, sender)).toHaveProperty('manifest')
  await expect(documentExternal({ type: 'documentChunk', code, offset: 0 }, sender)).rejects.toThrow('documentRestricted')
  data.documentTransfer.createdAt = Date.now() - 600001
  await expect(documentExternal({ type: 'documentReview', code }, sender)).rejects.toThrow('documentExpired')
})
it('transfers bytes only after confirmation, enforces offsets and consumes a completed capability exactly once', async () => {
  const { code, manifest } = await prepared()
  await documentExternal({ type: 'documentAuthorize', code }, sender)
  await expect(documentExternal({ type: 'documentChunk', code, offset: 1 }, sender)).rejects.toThrow('documentInvalid')
  const chunk = await documentExternal({ type: 'documentChunk', code, offset: 0 }, sender)
  expect(atob(chunk.base64)).toBe('%PDF-test-file')
  await expect(documentExternal({ type: 'documentComplete', code, sha256: 'bad' }, sender)).rejects.toThrow('documentInvalid')
  expect(await documentExternal({ type: 'documentComplete', code, sha256: manifest.sha256 }, sender)).toEqual({ saved: true })
  expect(data.documentJob.state).toBe('downloaded')
  expect(await stagedFile('job')).toBeUndefined()
  await expect(documentExternal({ type: 'documentChunk', code, offset: 0 }, sender)).rejects.toThrow('documentExpired')
  await expect(documentInternal({ type: 'documentCancel', jobId: 'job' })).rejects.toThrow('documentInvalid')
})
it('rejects unsupported types and wrong active courses before injecting any file fetch', async () => {
  data.detected = { at: Date.now(), courses: [{ ...course, sections: [{ ...course.sections[0], activities: [{ title: 'Assignment', type: 'assignment', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=82' }] }] }] }
  await expect(documentInternal({ type: 'documentStart', courseUrl, resourceUrl: 'https://elearning.unitbv.ro/mod/assign/view.php?id=82' })).rejects.toThrow('documentUnsupported')
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
  data.detected = { at: Date.now(), courses: [course] }
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url: 'https://elearning.unitbv.ro/course/view.php?id=999' }])
  await expect(documentInternal({ type: 'documentStart', courseUrl, resourceUrl })).rejects.toThrow('documentRestricted')
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
})
it('reports unavailable staged bytes and allows cancelling a transfer without a fake save', async () => {
  const { code } = await prepared()
  await documentExternal({ type: 'documentAuthorize', code }, sender)
  await stagedFile('job', null)
  await expect(documentExternal({ type: 'documentChunk', code, offset: 0 }, sender)).rejects.toThrow('documentExpired')
  await documentExternal({ type: 'documentCancelTransfer', code }, sender)
  expect(data.documentTransfer).toBeUndefined()
  expect(data.documentJob.state).toBe('ready')
})
it('returns promptly on explicit start, reports failures and supports cancellation without blocking behind the fetch', async () => {
  data.detected = { at: Date.now(), courses: [course] }
  let finish: (value: unknown) => void = () => {}
  chrome.scripting.executeScript.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const started = await documentInternal({ type: 'documentStart', courseUrl, resourceUrl })
  expect(started.job.state).toBe('downloading')
  await documentInternal({ type: 'documentCancel', jobId: started.job.id })
  finish([{ result: { error: 'documentNetwork' } }])
  await vi.waitFor(() => expect(data.documentJob.state).toBe('cancelled'))
  expect(data.documentJob.manifest).toBeUndefined()
})
it('stages verified file bytes after an explicit request but does not mark them downloaded before website confirmation', async () => {
  data.detected = { at: Date.now(), courses: [course] }
  const bytes = '%PDF-test-file'
  const sha = await sha256(new TextEncoder().encode(bytes).buffer)
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { name: 'Introducere.pdf', mime: 'application/pdf', size: bytes.length, sha256: sha, base64: btoa(bytes) } }])
  const started = await documentInternal({ type: 'documentStart', courseUrl, resourceUrl })
  await vi.waitFor(() => expect(data.documentJob.state).toBe('ready'))
  expect(data.documentJob.manifest).toMatchObject({ courseId: '239', resourceUrl, sha256: sha })
  expect(await (await stagedFile(started.job.id)).blob.text()).toBe(bytes)
  expect(chrome.scripting.executeScript).toHaveBeenCalledWith(expect.objectContaining({ world: 'ISOLATED', target: { tabId: 1 } }))
  await documentInternal({ type: 'documentCancel', jobId: started.job.id })
  expect(await stagedFile(started.job.id)).toBeUndefined()
})
it.each([['documentNetwork', 'failed'], ['documentRestricted', 'restricted']])('retains the actual %s failure instead of staging fake bytes', async (error, state) => {
  data.detected = { at: Date.now(), courses: [course] }
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { error } }])
  const started = await documentInternal({ type: 'documentStart', courseUrl, resourceUrl })
  await vi.waitFor(() => expect(data.documentJob.state).toBe(state))
  expect(data.documentJob.error).toBe(error)
  expect(await stagedFile(started.job.id)).toBeUndefined()
})

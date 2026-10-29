// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { downloadInPage } from '../extension/download-in-page.js'
import { documentManifest, documentName, fileResource, MAX_DOCUMENT_BYTES } from '../extension/document-contract.js'
import { saveUNITBVDocument, sha256 } from '../src/documents/unitbvDocuments'
import { importBrowserCourses, readBrowserCourses, browserCatalog } from '../src/data/browserCourseImport'
import { listDocuments, getDocumentBlob, storeDocuments } from '../src/data/documentStorage'
import * as storage from '../src/data/documentStorage'
import { createCourseZip } from '../src/documents/createZip'
import JSZip from 'jszip'

const origin = 'https://elearning.unitbv.ro'
const courseUrl = `${origin}/course/view.php?id=239`
const resourceUrl = `${origin}/mod/resource/view.php?id=82`
const directUrl = `${origin}/pluginfile.php/24/mod_resource/content/1/Introducere.pdf`
const request = { jobId: 'test-job', courseId: '239', resourceUrl: directUrl }
const pdf = '%PDF-1.7\nSynthetic test fixture only'
const record = { title: 'Etica în afaceri', url: courseUrl, source: 'unitbv-visible-dom' }
const sections = [{ id: 'id:44', title: 'General', position: 0, activities: [{ title: 'Introducere', type: 'file', url: resourceUrl }] }]

function response(body: string | Uint8Array, url = directUrl, headers: Record<string, string> = {}, status = 200) {
  const result = new Response(body, { status, headers: { 'content-type': 'application/pdf', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('location', { origin, pathname: '/course/view.php', href: courseUrl })
  vi.stubGlobal('fetch', vi.fn(async () => response(pdf)))
})
afterEach(() => {
  delete (globalThis as any).__academicHubDocumentJob
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers()
})

it('downloads verified bytes with same-origin credentials, never reading or transferring session secrets', async () => {
  const result = await downloadInPage(request)
  expect(result).toMatchObject({ name: 'Introducere.pdf', mime: 'application/pdf', size: pdf.length })
  expect(atob(result.base64)).toBe(pdf)
  expect(result.sha256).toBe(await sha256(new TextEncoder().encode(pdf).buffer))
  expect(fetch).toHaveBeenCalledExactlyOnceWith(directUrl, expect.objectContaining({ credentials: 'same-origin', redirect: 'error', mode: 'same-origin' }))
  expect(Object.keys(result).sort()).toEqual(['base64', 'mime', 'name', 'sha256', 'size'])
})
it('resolves only an actual resource file anchor from the Moodle resource view response', async () => {
  const landingUrl = `${resourceUrl}&forceview=1&redirect=0`
  vi.mocked(fetch).mockResolvedValueOnce(response(`<a href="${directUrl}?forcedownload=1">Download</a><input name="sesskey" value="never-extract">`, landingUrl, { 'content-type': 'text/html' }))
  const result = await downloadInPage({ ...request, resourceUrl })
  expect(result.name).toBe('Introducere.pdf')
  expect(fetch).toHaveBeenNthCalledWith(2, directUrl, expect.any(Object))
  expect(JSON.stringify(result)).not.toContain('never-extract')
})
it('accepts a resource handler returning an actual attachment directly but requires its real filename', async () => {
  const url = `${resourceUrl}&forceview=1&redirect=0`
  vi.mocked(fetch).mockResolvedValueOnce(response(pdf, url, { 'content-disposition': 'attachment; filename="Material.pdf"' }))
  expect(await downloadInPage({ ...request, resourceUrl })).toMatchObject({ name: 'Material.pdf', mime: 'application/pdf' })
  expect(fetch).toHaveBeenCalledTimes(1)
  vi.mocked(fetch).mockResolvedValueOnce(response(pdf, url))
  expect(await downloadInPage({ ...request, resourceUrl })).toEqual({ error: 'documentName' })
  vi.mocked(fetch).mockResolvedValueOnce(response(pdf, url, { 'content-disposition': "attachment; filename*=ISO-8859-1''Material.pdf" }))
  expect(await downloadInPage({ ...request, resourceUrl })).toEqual({ error: 'documentName' })
})
it.each(['assignment', 'forum', 'announcement', 'quiz', 'folder', 'link'])('rejects %s activity types even if their URL resembles a file', type => {
  expect(() => fileResource({ type, url: resourceUrl })).toThrow('documentUnsupported')
})
it.each([
  `${origin}/mod/assign/view.php?id=82`, `${origin}/mod/folder/view.php?id=82`,
  'https://example.com/file.pdf', `${origin}/pluginfile.php/24/mod_folder/content/1/a.pdf`,
])('rejects unsupported or foreign resource URL %s', url => {
  expect(() => fileResource({ type: 'file', url })).toThrow()
})
it.each([401, 403, 302, 404, 500])('rejects HTTP %i instead of storing an error as a document', async status => {
  vi.mocked(fetch).mockResolvedValueOnce(response('Error', directUrl, {}, status))
  expect(await downloadInPage(request)).toEqual({ error: [401, 403, 302].includes(status) ? 'documentRestricted' : 'documentHttp' })
})
it('rejects authentication redirects, mismatched final URLs and login HTML', async () => {
  const redirected = response('Login', `${origin}/login/index.php`)
  Object.defineProperty(redirected, 'redirected', { value: true })
  vi.mocked(fetch).mockResolvedValueOnce(redirected)
  expect(await downloadInPage(request)).toEqual({ error: 'documentRestricted' })
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Redirect blocked'))
  expect(await downloadInPage(request)).toEqual({ error: 'documentNetwork' })
  vi.mocked(fetch).mockResolvedValueOnce(response('<html><form id="login">Sign in</form></html>', directUrl, { 'content-type': 'text/html' }))
  expect(await downloadInPage(request)).toEqual({ error: 'documentContent' })
})
it.each([
  [pdf, 'image/png'], ['<html>Login</html>', 'application/octet-stream'], ['not a PDF', 'application/pdf'],
  ['{"errorcode":"requirelogin","message":"Login required"}', 'application/octet-stream'],
  ['<error>Access denied</error>', 'application/octet-stream'],
])('rejects incompatible content %s / %s', async (body, mime) => {
  vi.mocked(fetch).mockResolvedValueOnce(response(body, directUrl, { 'content-type': mime }))
  expect(await downloadInPage(request)).toEqual({ error: 'documentContent' })
})
it('preserves arbitrary original extensions and sanitizes path traversal without inventing a file name', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(response('arbitrary binary bytes', directUrl, { 'content-type': 'application/octet-stream', 'content-disposition': "attachment; filename*=UTF-8''Date%20curs.abc" }))
  expect(await downloadInPage(request)).toMatchObject({ name: 'Date curs.abc', mime: 'application/octet-stream' })
  expect(documentName('../CON?.txt')).toBe('_CON_.txt')
  expect(documentName('CON.txt')).toBe('_CON.txt')
  expect(() => documentName('')).toThrow('documentName')
})
it.each(['docx', 'pptx', 'xlsx', 'odt', 'zip'])('supports real ZIP-container %s extensions', async extension => {
  vi.mocked(fetch).mockResolvedValueOnce(response(new Uint8Array([80, 75, 3, 4, 10]), directUrl, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="Material.${extension}"` }))
  expect(await downloadInPage(request)).toMatchObject({ name: `Material.${extension}`, size: 5 })
})
it.each(['doc', 'ppt', 'xls'])('supports legacy Office %s with its actual OLE signature', async extension => {
  vi.mocked(fetch).mockResolvedValueOnce(response(new Uint8Array([208, 207, 17, 224, 161, 177, 26, 225, 1]), directUrl, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="Material.${extension}"` }))
  expect(await downloadInPage(request)).toMatchObject({ name: `Material.${extension}` })
})
it.each([['txt', 'text/plain'], ['csv', 'text/csv']])('supports %s text files without guessing their type', async (extension, mime) => {
  vi.mocked(fetch).mockResolvedValueOnce(response('name,value\nfirst,1', directUrl, { 'content-type': mime, 'content-disposition': `attachment; filename="Material.${extension}"` }))
  expect(await downloadInPage(request)).toMatchObject({ name: `Material.${extension}`, mime })
})
it('supports an actual image signature and rejects an Office extension with incompatible MIME', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1]), directUrl, { 'content-type': 'image/png', 'content-disposition': 'attachment; filename="Diagrama.png"' }))
  expect(await downloadInPage(request)).toMatchObject({ name: 'Diagrama.png', mime: 'image/png' })
  vi.mocked(fetch).mockResolvedValueOnce(response(new Uint8Array([80, 75, 3, 4, 1]), directUrl, { 'content-type': 'image/png', 'content-disposition': 'attachment; filename="Material.docx"' }))
  expect(await downloadInPage(request)).toEqual({ error: 'documentContent' })
})
it('rejects oversized, truncated and interrupted responses', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(response(pdf, directUrl, { 'content-length': String(MAX_DOCUMENT_BYTES + 1) }))
  expect(await downloadInPage(request)).toEqual({ error: 'documentTooLarge' })
  vi.mocked(fetch).mockResolvedValueOnce(response(pdf, directUrl, { 'content-length': '1000' }))
  expect(await downloadInPage(request)).toEqual({ error: 'documentNetwork' })
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError('connection interrupted'))
  expect(await downloadInPage(request)).toEqual({ error: 'documentNetwork' })
})
it('cancels a pending fetch and clears the active content-script job', async () => {
  vi.mocked(fetch).mockImplementationOnce(async (_, options) => new Promise((_, reject) => options!.signal!.addEventListener('abort', () => reject(new Error('aborted')))))
  const pending = downloadInPage(request)
  ;(globalThis as any).__academicHubDocumentJob.controller.abort()
  expect(await pending).toEqual({ error: 'documentCancelled' })
  expect((globalThis as any).__academicHubDocumentJob).toBeUndefined()
})
it('bounds a stalled download to 25 seconds and reports a timeout', async () => {
  vi.useFakeTimers()
  vi.mocked(fetch).mockImplementationOnce(async (_, options) => new Promise((_, reject) => options!.signal!.addEventListener('abort', () => reject(new Error('aborted')))))
  const pending = downloadInPage(request)
  await vi.advanceTimersByTimeAsync(25000)
  expect(await pending).toEqual({ error: 'documentTimeout' })
})
it('does not synthesize links from resource IDs or accept ambiguous/resource-login HTML', async () => {
  for (const html of ['<p>No downloadable file</p>', `<a href="${directUrl}">A</a><a href="${directUrl.replace('Introducere', 'Other')}">B</a>`, `<form id="login"><a href="${directUrl}">A</a></form>`, `<script>const fake='<a href="${directUrl}">'</script>`]) {
    vi.mocked(fetch).mockResolvedValueOnce(response(html, `${resourceUrl}&forceview=1&redirect=0`, { 'content-type': 'text/html' }))
    expect((await downloadInPage({ ...request, resourceUrl })).error).toMatch(/^document(?:Unsupported|Restricted)$/)
  }
})

async function importedFile(content = pdf) {
  importBrowserCourses([record], localStorage)
  importBrowserCourses([{ ...record, sections }], localStorage)
  const blob = new Blob([content], { type: 'application/pdf' })
  const manifest = documentManifest({ courseId: '239', courseUrl, resourceUrl, sectionId: 'id:44', sectionTitle: 'General', name: 'Introducere.pdf', mime: 'application/pdf', size: blob.size, sha256: await sha256(await blob.arrayBuffer()) })
  return { blob, manifest }
}
it('saves stable IndexedDB records, avoids duplicates and updates changed bytes without changing uploads or catalog preferences', async () => {
  const first = await importedFile()
  localStorage.setItem('academic-hub-test-favorite', 'keep')
  const upload = { id: 'my-upload', courseKey: 'unitbv-browser:unitbv-visible-239', section: 'general' as const, name: 'my.txt', mime: 'text/plain', size: 5, origin: 'upload' as const, createdAt: '2026-01-01' }
  await storeDocuments([{ metadata: upload, blob: new Blob(['local']) }])
  const saved = await saveUNITBVDocument(first.manifest, first.blob)
  expect(saved.unchanged).toBe(false)
  expect((await saveUNITBVDocument(first.manifest, first.blob)).unchanged).toBe(true)
  expect(await listDocuments()).toHaveLength(2)
  const renamed = await saveUNITBVDocument({ ...first.manifest, name: 'Introducere nouă.pdf' }, first.blob)
  expect(renamed.document.id).toBe(saved.document.id)
  expect(renamed.unchanged).toBe(false)
  expect(renamed.document.name).toBe('Introducere nouă.pdf')
  const second = await importedFile(pdf + ' updated')
  const updated = await saveUNITBVDocument(second.manifest, second.blob)
  expect(updated.document.id).toBe(saved.document.id)
  expect(await (await getDocumentBlob(saved.document.id))!.text()).toBe(pdf + ' updated')
  expect(await listDocuments()).toContainEqual(upload)
  expect(localStorage.getItem('academic-hub-test-favorite')).toBe('keep')
  const courses = browserCatalog(readBrowserCourses(localStorage).snapshot)
  const zip = await createCourseZip(courses, await listDocuments(), getDocumentBlob, () => {})
  const contents = await JSZip.loadAsync(zip.bytes!)
  expect(await contents.file('Etica în afaceri/General/Introducere.pdf')!.async('string')).toBe(pdf + ' updated')
})
it('rejects unknown resources and digest mismatches before storage', async () => {
  const { manifest, blob } = await importedFile()
  await expect(saveUNITBVDocument({ ...manifest, resourceUrl: `${origin}/mod/resource/view.php?id=99` }, blob)).rejects.toThrow('unitbvDownload.unknownResource')
  await expect(saveUNITBVDocument({ ...manifest, sha256: '0'.repeat(64) }, blob)).rejects.toThrow('unitbvDownload.invalid')
  expect(await listDocuments()).toHaveLength(0)
})
it('reports storage failure and retains previous file bytes rather than claiming an update succeeded', async () => {
  const first = await importedFile()
  const saved = await saveUNITBVDocument(first.manifest, first.blob)
  const second = await importedFile(pdf + ' changed')
  vi.spyOn(storage, 'storeDocuments').mockRejectedValueOnce(new DOMException('Quota exceeded', 'QuotaExceededError'))
  await expect(saveUNITBVDocument(second.manifest, second.blob)).rejects.toThrow('unitbvDownload.storage')
  expect(await (await getDocumentBlob(saved.document.id))!.text()).toBe(pdf)
})
it('does not misreport a committed save when cross-tab notifications are unavailable', async () => {
  const { manifest, blob } = await importedFile()
  vi.stubGlobal('BroadcastChannel', class { constructor() { throw new Error('Disabled by browser') } })
  expect((await saveUNITBVDocument(manifest, blob)).unchanged).toBe(false)
  expect(await listDocuments()).toHaveLength(1)
})

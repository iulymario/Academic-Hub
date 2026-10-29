// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { inspectFolderPage } from '../extension/folder-page.js'
import { folderInternal } from '../extension/folder-jobs.js'
import { normalizeCourses } from '../extension/protocol.js'
import { documentManifest, fileResource } from '../extension/document-contract.js'
import { downloadInPage } from '../extension/download-in-page.js'
import { batchPlan, folderBatchCourse } from '../extension/batch-contract.js'
import { importBrowserCourses, readBrowserCourses, browserCatalog } from '../src/data/browserCourseImport'
import { mergeBrowserSections } from '../src/data/browserSections'
import { saveUNITBVDocument, sha256 } from '../src/documents/unitbvDocuments'
import * as documentStorage from '../src/data/documentStorage'
import { listDocuments, getDocumentBlob } from '../src/data/documentStorage'
import { createCourseZip } from '../src/documents/createZip'
import JSZip from 'jszip'
import { DocumentProvider } from '../src/hooks/useDocuments'
import { MemoryRouter } from 'react-router-dom'
import { runCourseBatch } from '../src/documents/courseBatch'
import { storeDocuments } from '../src/data/documentStorage'
import ImportedFolderActions from '../src/components/documents/ImportedFolderActions'
import i18n, { i18nReady } from '../src/i18n'

const origin = 'https://elearning.unitbv.ro', courseUrl = `${origin}/course/view.php?id=239`, folderUrl = `${origin}/mod/folder/view.php?id=70`
const fileUrl = `${origin}/pluginfile.php/100/mod_folder/content/0/Seminar.pdf`
const folder = { title: 'Materiale Seminar Finante - IE', type: 'folder', url: folderUrl }
const file = { title: 'Seminar.pdf', type: 'file', url: fileUrl, parentFolderUrl: folderUrl, extension: 'pdf' }
const course = { title: 'Finanțe', url: courseUrl, source: 'unitbv-visible-dom', sections: [{ id: 'id:2', title: 'General', position: 0, activities: [folder, file] }] }
const fixture = `<main id="region-main"><div id="folder_tree0"><a href="${fileUrl}?forcedownload=1">Seminar.pdf</a><a href="${fileUrl}">Seminar.pdf</a><a href="${origin}/pluginfile.php/100/mod_folder/content/0/Tabel.xlsx">Tabel.xlsx</a><div hidden><a href="${origin}/pluginfile.php/100/mod_folder/content/0/hidden.pdf">Hidden</a></div><a href="https://evil.example/file.pdf">External</a><a href="${origin}/mod/assign/view.php?id=5">Assignment</a><a href="${origin}/mod/folder/download_folder.php?id=70">Download folder</a></div><a href="${origin}/pluginfile.php/100/mod_folder/content/0/unrelated.pdf">Unrelated</a><input type="password" value="not-read"></main>`
const pdf = '%PDF-1.7\nSynthetic test file only'
function response(body = pdf, status = 200, mime = 'application/pdf', url = fileUrl) {
  const result = new Response(body, { status, headers: { 'content-type': mime } })
  Object.defineProperty(result, 'url', { value: url }); return result
}
beforeEach(async () => {
  localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); vi.stubGlobal('crypto', webcrypto)
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  vi.stubGlobal('fetch', vi.fn(async () => response()))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren(); delete (globalThis as any).__academicHubDocumentJob })
async function inspect(html = fixture, current = folderUrl) {
  document.body.innerHTML = html; vi.stubGlobal('location', new URL(current)); vi.useFakeTimers()
  try { const pending = inspectFolderPage(folderUrl); await vi.advanceTimersByTimeAsync(3200); const result = await pending; expect(vi.getTimerCount()).toBe(0); return result } finally { vi.useRealTimers(); document.body.replaceChildren() }
}
it('reads only visible folder-tree links, deduplicates, preserves observed filenames and performs no downloads', async () => {
  const result = await inspect()
  expect(result.requiresInteraction).toBe(true)
  expect(result.files).toEqual([file, { title: 'Tabel.xlsx', type: 'file', url: `${origin}/pluginfile.php/100/mod_folder/content/0/Tabel.xlsx`, parentFolderUrl: folderUrl, extension: 'xlsx' }])
  expect(fetch).not.toHaveBeenCalled()
  expect(JSON.stringify(result)).not.toMatch(/not-read|hidden.pdf|unrelated.pdf|evil|assign|forcedownload/)
  expect(normalizeCourses([course])[0].sections[0].activities[1]).toEqual(file)
})
it('reports unsupported and empty folders honestly and accepts content loaded only after the click', async () => {
  expect(await inspect('<main></main>')).toEqual({ error: 'folderUnsupported' })
  expect(await inspect('<main id="region-main"><div id="folder_tree0"></div></main>')).toEqual({ error: 'folderEmpty' })
  expect(await inspect(fixture, courseUrl)).toEqual({ error: 'folderUnsupported' })
  document.body.innerHTML = '<main id="region-main"></main>'; vi.stubGlobal('location', new URL(folderUrl)); vi.useFakeTimers()
  const pending = inspectFolderPage(folderUrl)
  setTimeout(() => { document.body.innerHTML = fixture }, 1200)
  await vi.advanceTimersByTimeAsync(3200)
  expect((await pending).files).toHaveLength(2)
})
it('never treats a folder, assignment or unbound folder child as a file', () => {
  expect(() => fileResource(folder)).toThrow('documentUnsupported')
  expect(() => fileResource({ ...file, parentFolderUrl: undefined })).toThrow('documentUnsupported')
  expect(() => fileResource({ ...file, type: 'assignment' })).toThrow('documentUnsupported')
  expect(() => normalizeCourses([{ ...course, sections: [{ ...course.sections[0], activities: [file] }] }])).toThrow()
  expect(() => normalizeCourses([{ ...course, sections: [{ ...course.sections[0], activities: [folder, { ...file, parentFolderUrl: `${origin}/mod/assign/view.php?id=70` }] }] }])).toThrow()
  expect(fileResource(file)).toBe(fileUrl)
})
it('reuses the verified individual fetch path on the known folder or course page and enforces response checks', async () => {
  for (const context of [folderUrl, courseUrl]) {
    vi.stubGlobal('location', new URL(context))
    expect(await downloadInPage({ jobId: 'folder-file', courseId: '239', resourceUrl: fileUrl, parentFolderUrl: folderUrl })).toMatchObject({ name: 'Seminar.pdf', mime: 'application/pdf', size: pdf.length })
  }
  vi.stubGlobal('location', new URL(`${origin}/mod/folder/view.php?id=99`))
  expect(await downloadInPage({ jobId: 'folder-file', courseId: '239', resourceUrl: fileUrl, parentFolderUrl: folderUrl })).toEqual({ error: 'documentRestricted' })
  vi.stubGlobal('location', new URL(folderUrl))
  for (const [body, status, mime, error] of [['Denied', 403, 'text/plain', 'documentRestricted'], ['<html>Login</html>', 200, 'text/html', 'documentContent'], ['wrong PDF', 200, 'application/pdf', 'documentContent']] as const) {
    vi.mocked(fetch).mockResolvedValueOnce(response(body, status, mime))
    expect(await downloadInPage({ jobId: 'folder-file', courseId: '239', resourceUrl: fileUrl, parentFolderUrl: folderUrl })).toEqual({ error })
  }
})
it('saves folder files under stable resource identities, avoids duplicates and includes bytes in the existing course ZIP', async () => {
  importBrowserCourses([course], localStorage, { allowNewSynchronized: true })
  const bytes = new TextEncoder().encode(pdf).buffer, blob = new Blob([bytes], { type: 'application/pdf' })
  const manifest = documentManifest({ courseId: '239', courseUrl, resourceUrl: fileUrl, parentFolderUrl: folderUrl, sectionId: 'id:2', sectionTitle: 'General', name: 'Seminar.pdf', mime: blob.type, size: blob.size, sha256: await sha256(bytes) })
  await saveUNITBVDocument(manifest, blob)
  expect((await saveUNITBVDocument(manifest, blob)).unchanged).toBe(true)
  expect(await listDocuments()).toHaveLength(1)
  const result = await createCourseZip(browserCatalog(readBrowserCourses(localStorage).snapshot), await listDocuments(), getDocumentBlob, () => {})
  const zip = await JSZip.loadAsync(result.bytes!)
  expect(await zip.file('Finanțe/General/Seminar.pdf')!.async('string')).toBe(pdf)
  expect(batchPlan(course).items).toHaveLength(1)
  expect(batchPlan(course).items[0].resourceUrl).toBe(fileUrl)
})
it('repairs stable section titles on re-sync, preserves unseen activities/children and keeps legacy cache identities', () => {
  importBrowserCourses([{ ...course, sections: [{ ...course.sections[0], title: 'General Collapse all' }] }], localStorage, { allowNewSynchronized: true })
  importBrowserCourses([{ ...course, sections: [{ ...course.sections[0], activities: [folder] }] }], localStorage)
  const section = readBrowserCourses(localStorage).snapshot.records[0].sections![0]
  expect(section.title).toBe('General'); expect(section.id).toBe('id:2'); expect(section.activities).toHaveLength(2)
  expect(section.activities.find(item => item.url === fileUrl)).toEqual(file)
  const legacy = mergeBrowserSections([{ ...section, id: 'name:General Collapse all', title: 'General Collapse all' }], [{ ...section, id: 'name:General' }])
  expect(legacy).toHaveLength(1); expect(legacy[0].id).toBe('name:General Collapse all'); expect(legacy[0].title).toBe('General')
})
it('requires a recent known course/folder before inspection and reuses the reviewed metadata packet', async () => {
  const data: Record<string, any> = { detected: { at: Date.now(), courses: [{ ...course, sections: [{ ...course.sections[0], activities: [folder] }] }] } }
  const chrome = { storage: { session: { get: vi.fn(async () => data), set: vi.fn(async (value: any) => Object.assign(data, value)), remove: vi.fn(async () => {}) } }, tabs: { query: vi.fn(async () => [{ id: 1, url: folderUrl }]), create: vi.fn(async () => ({})) }, scripting: { executeScript: vi.fn(async () => [{ result: { files: [file], skipped: 0 } }]) } }
  vi.stubGlobal('chrome', chrome)
  expect((await folderInternal({ type: 'folderInspect' })).courses[0].sections[0].activities).toEqual([folder, file])
  expect((await folderInternal({ type: 'folderInspect' })).courses[0].sections[0].activities).toHaveLength(2)
  expect(chrome.tabs.create).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled()
  data.detected.at = Date.now() - 600001
  await expect(folderInternal({ type: 'folderInspect' })).rejects.toThrow('folderContext')
})
it('shows accessible bilingual folder review with truthful empty state and official fallback', async () => {
  const user = userEvent.setup()
  render(<DocumentProvider><ImportedFolderActions activity={folder} children={[]} /></DocumentProvider>)
  const trigger = screen.getByRole('button', { name: 'View folder contents: Materiale Seminar Finante - IE' })
  trigger.focus(); await user.click(trigger)
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByText('Folder contents have not been read yet. Open the folder in UNITBV and use the extension.')).toBeTruthy()
  expect(screen.getAllByRole('link', { name: /Open in UNITBV/ }).every(link => link.getAttribute('href') === folderUrl)).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(document.activeElement).toBe(trigger)
  await i18n.changeLanguage('ro')
  expect(await screen.findByRole('button', { name: 'Vezi conținutul folderului: Materiale Seminar Finante - IE' })).toBeTruthy()
})

it('preserves saved folder bytes if an update encounters a storage error', async () => {
  importBrowserCourses([course], localStorage, { allowNewSynchronized: true })
  const bytes = new TextEncoder().encode(pdf).buffer, blob = new Blob([bytes], { type: 'application/pdf' })
  const manifest = { courseId: '239', courseUrl, resourceUrl: fileUrl, parentFolderUrl: folderUrl, sectionId: 'id:2', sectionTitle: 'General', name: 'Seminar.pdf', mime: blob.type, size: blob.size, sha256: await sha256(bytes) }
  const saved = await saveUNITBVDocument(manifest, blob)
  const updated = new Blob([pdf + '\nUpdated'], { type: 'application/pdf' })
  vi.spyOn(documentStorage, 'storeDocuments').mockRejectedValueOnce(new Error('quota'))
  await expect(saveUNITBVDocument({ ...manifest, size: updated.size, sha256: await sha256(await updated.arrayBuffer()) }, updated)).rejects.toThrow('unitbvDownload.storage')
  expect((await getDocumentBlob(saved.document.id))?.size).toBe(blob.size)
  expect(await listDocuments()).toHaveLength(1)
})
it('cancels a folder file fetch without storing bytes or leaking the job', async () => {
  vi.stubGlobal('location', new URL(folderUrl))
  vi.mocked(fetch).mockImplementationOnce(async (_, options) => new Promise((_, reject) => options!.signal!.addEventListener('abort', () => reject(new Error('aborted')))))
  const pending = downloadInPage({ jobId: 'cancel-folder', courseId: '239', resourceUrl: fileUrl, parentFolderUrl: folderUrl })
  ;(globalThis as any).__academicHubDocumentJob.controller.abort()
  expect(await pending).toEqual({ error: 'documentCancelled' })
  expect((globalThis as any).__academicHubDocumentJob).toBeUndefined()
  expect(await listDocuments()).toEqual([])
})

it('reads the confirmed Finance filename from a nested upstream-style tree outside main and ignores collapsed/unrelated files', async () => {
  // Confirmed name and folder ID; synthetic context/file URLs, not a live UNITBV capture.
  const name = 'Seminar 1. Mecanismul Finantelor Publice. Evolutia cheltuielilor publice.pdf'
  const actualLink = `${origin}/pluginfile.php/100/mod_folder/content/0/${encodeURIComponent(name)}`
  const official = `${origin}/mod/folder/view.php?id=28031`
  document.body.innerHTML = `<div class="foldertree"><div id="folder_tree9" class="filemanager"><ul><li><span>Nested</span><ul><li><span class="fp-filename-icon"><a href="${actualLink}?forcedownload=1"><img alt="PDF"><span class="fp-filename">${name}</span></a></span></li></ul><ul hidden><a href="${origin}/pluginfile.php/100/mod_folder/content/0/Hidden.pdf">Hidden.pdf</a></ul></li></ul></div></div><form method="get" action="/mod/folder/download_folder.php"><input type="hidden" name="id" value="28031"><input type="hidden" name="sesskey" value="never-read"><button>Download folder</button></form>`
  vi.stubGlobal('location', new URL(official)); vi.useFakeTimers()
  const pending = inspectFolderPage(official); await vi.advanceTimersByTimeAsync(3200)
  const result = await pending
  expect(result.files).toEqual([{ title: name, type: 'file', url: actualLink, parentFolderUrl: official, extension: 'pdf' }])
  expect(result.trees).toBe(1); expect(fetch).not.toHaveBeenCalled(); expect(JSON.stringify(result)).not.toContain('never-read')
})
it('supports observed Moodle query-file links without inventing slash-argument URLs', async () => {
  const path = '/100/mod_folder/content/0/Real document.pdf'
  const actual = `${origin}/pluginfile.php?${new URLSearchParams({ file: path })}`
  const result = await inspect(`<main><div class="foldertree"><a href="${actual}&amp;forcedownload=1">Real document.pdf</a></div></main>`)
  expect(result.files[0]).toMatchObject({ title: 'Real document.pdf', url: actual, parentFolderUrl: folderUrl })
  expect(fileResource(result.files[0])).toBe(actual)
  vi.stubGlobal('location', new URL(folderUrl)); vi.mocked(fetch).mockResolvedValueOnce(response(pdf, 200, 'application/pdf', actual))
  expect(await downloadInPage({ jobId: 'query-file', courseId: '239', resourceUrl: actual, parentFolderUrl: folderUrl })).toMatchObject({ name: 'Real document.pdf', size: pdf.length })
  expect(() => fileResource({ ...file, url: `${origin}/pluginfile.php?${new URLSearchParams({ file: '/100/mod_folder/content/0/../secret.pdf' })}` })).toThrow()
})
it('reuses folder-only cached files in the existing batch/ZIP path, excluding local uploads and other folder children', async () => {
  const anotherFolder = { ...folder, title: 'Other', url: `${origin}/mod/folder/view.php?id=71` }
  const anotherFile = { ...file, title: 'Other.pdf', url: `${origin}/pluginfile.php/101/mod_folder/content/0/Other.pdf`, parentFolderUrl: anotherFolder.url }
  const full = { ...course, sections: [{ ...course.sections[0], activities: [folder, file, anotherFolder, anotherFile, { title: 'Teme proiect', type: 'page', url: `${origin}/mod/page/view.php?id=28673` }] }] }
  importBrowserCourses([full], localStorage, { allowNewSynchronized: true })
  const bytes = new TextEncoder().encode(pdf).buffer, blob = new Blob([bytes], { type: 'application/pdf' })
  const manifest = { courseId: '239', courseUrl, resourceUrl: fileUrl, parentFolderUrl: folderUrl, sectionId: 'id:2', sectionTitle: 'General', name: 'Seminar.pdf', mime: blob.type, size: blob.size, sha256: await sha256(bytes) }
  const saved = await saveUNITBVDocument(manifest, blob)
  await storeDocuments([{ metadata: { id: 'unrelated-upload', courseKey: saved.document.courseKey, section: 'general', name: 'personal.txt', mime: 'text/plain', origin: 'upload', size: 4, createdAt: new Date().toISOString() }, blob: new Blob(['safe']) }])
  const plan = batchPlan(folderBatchCourse(full, folderUrl))
  expect(plan.items.map(item => item.resourceUrl)).toEqual([fileUrl])
  const report = await runCourseBatch(plan, { extension: null, refresh: false, includeLocalUploads: false, signal: new AbortController().signal, progress: () => {} })
  expect(report.documentIds).toEqual([saved.document.id]); expect(report.reused).toBe(1)
  const result = await createCourseZip(browserCatalog(readBrowserCourses(localStorage).snapshot), (await listDocuments()).filter(doc => report.documentIds.includes(doc.id)), getDocumentBlob, () => {})
  const zip = await JSZip.loadAsync(result.bytes!)
  expect(Object.keys(zip.files).filter(path => !zip.files[path].dir)).toEqual(['Finanțe/General/Seminar.pdf'])
  expect(() => folderBatchCourse(full, `${origin}/mod/folder/view.php?id=999`)).toThrow('batchInvalid')
  importBrowserCourses([{ ...full, sections: [{ ...full.sections[0], activities: [folder, anotherFolder] }] }], localStorage)
  expect(readBrowserCourses(localStorage).snapshot.records[0].sections![0].activities).toHaveLength(5)
  expect((await getDocumentBlob(saved.document.id))?.size).toBe(blob.size)
})
it('offers a folder-scoped ZIP confirmation route with an honest file status', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><DocumentProvider><ImportedFolderActions activity={folder} children={[file]} courseUrl={courseUrl} courseKey="unitbv-browser:unitbv-visible-239" /></DocumentProvider></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'View folder contents: Materiale Seminar Finante - IE' }))
  expect(screen.getByText('Not downloaded')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Download folder (.ZIP)' })).toBeTruthy()
})

it.each([390, 1024])('keeps a full Finance filename in a dedicated flexible row at a %ipx viewport', async width => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  const long = 'Seminar 1. Mecanismul Finantelor Publice. Evolutia cheltuielilor publice.pdf'
  const user = userEvent.setup()
  render(<MemoryRouter><DocumentProvider><ImportedFolderActions activity={folder} children={[{ ...file, title: long }]} courseUrl={courseUrl} courseKey="unitbv-browser:unitbv-visible-239" /></DocumentProvider></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'View folder contents: Materiale Seminar Finante - IE' }))
  const name = screen.getByText(long)
  expect(name.getAttribute('title')).toBe(long)
  expect(name.className).toBe('folder-file-name')
  expect(name.closest('li')!.className).toBe('folder-file-row')
  expect(name.closest('li')!.children).toHaveLength(2)
  expect(screen.getByText('Not downloaded')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Preview:/ })).toBeNull()
})
it('uses a responsive two-column folder stylesheet instead of the icon-based three-column activity layout', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync('src/components/documents/ImportedFolderActions.css', 'utf8')
  expect(css).toContain('grid-template-columns: minmax(0, 1fr) minmax(180px, 260px)')
  expect(css).toContain('@media (max-width: 720px)')
  expect(css).toContain('grid-template-columns: minmax(0, 1fr)')
  expect(css).toContain('word-break: normal'); expect(css).toContain('flex-wrap: wrap')
  expect(css).not.toContain('word-break: break-all')
})

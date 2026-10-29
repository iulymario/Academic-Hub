// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import DocumentPreview from '../src/components/documents/DocumentPreview'
import { DocumentProvider } from '../src/hooks/useDocuments'
import { storeDocuments } from '../src/data/documentStorage'
import * as storage from '../src/data/documentStorage'
import { importBrowserCourses } from '../src/data/browserCourseImport'
import { previewFormat, validatePreviewBytes, decodePreviewText, TEXT_PREVIEW_LIMIT } from '../src/documents/preview'
import { storedResource } from '../src/documents/storedResource'
import * as files from '../src/documents/files'
import type { CourseDocument } from '../src/types/documents'
import i18n, { i18nReady } from '../src/i18n'
import { getDocument } from 'pdfjs-dist'

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: { workerSrc: '' }, getDocument: vi.fn(() => ({
  promise: Promise.resolve({ numPages: 2, getPage: async () => ({ cleanup: vi.fn(), getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }), render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }) }) }), destroy: vi.fn(async () => {}),
})) }))

const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239'
const resourceUrl = 'https://elearning.unitbv.ro/mod/resource/view.php?id=82'
const metadata = (name = 'Notes.csv', mime = 'text/csv', size = 10): CourseDocument => ({ id: 'stored-resource-82', courseKey: 'unitbv-browser:unitbv-visible-239', origin: 'unitbv', resourceId: resourceUrl, section: 'general', createdAt: '2026-01-01', name, mime, size })
const record = { title: 'Etica în afaceri', url: courseUrl, source: 'unitbv-visible-dom' }
const sections = [{ id: 'id:44', title: 'General', position: 0, activities: [
  { title: 'Course resource', type: 'file', url: resourceUrl },
  ...[['assignment', 'assign'], ['quiz', 'quiz'], ['forum', 'forum'], ['folder', 'folder']].map(([type, module], index) => ({ title: `${type}.pdf`, type, url: `https://elearning.unitbv.ro/mod/${module}/view.php?id=${90 + index}` })),
] }]
beforeEach(async () => {
  localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); window.scrollTo = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Preview must never fetch a document') }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const viewer = (document: CourseDocument, onClose = vi.fn()) => render(<DocumentProvider><DocumentPreview document={document} onClose={onClose} /></DocumentProvider>)
const course = () => {
  importBrowserCourses([record], localStorage); importBrowserCourses([{ ...record, sections }], localStorage)
  return render(<MemoryRouter initialEntries={['/courses/unitbv-visible-239']}><App /></MemoryRouter>)
}

it('associates cached resources by exact course/resource identity and availability, never by identical filenames', () => {
  const correct = metadata(), other = { ...correct, id: 'other', courseKey: 'unitbv-browser:unitbv-visible-999' }
  expect(storedResource([other, correct], ['other', correct.id], correct.courseKey, resourceUrl)).toBe(correct)
  expect(storedResource([other, correct], ['other'], correct.courseKey, resourceUrl)).toBeUndefined()
})
it('previews CSV as escaped text from IndexedDB without fetching UNITBV, and offers a separate local download/external action', async () => {
  const blob = new Blob(['name,value\n<script>alert(1)</script>,=HYPERLINK("bad")'], { type: 'text/csv' }), document = metadata('Notes.csv', 'text/csv', blob.size)
  await storeDocuments([{ metadata: document, blob }])
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  course(); const user = userEvent.setup()
  const row = screen.getByText('Course resource').closest('li')!
  await user.click(await within(row).findByRole('button', { name: 'Preview: Course resource' }))
  const dialog = await screen.findByRole('dialog', { name: 'Notes.csv' })
  const text = await within(dialog).findByLabelText('Local text content: Notes.csv')
  expect(text.textContent).toContain('<script>alert(1)</script>')
  expect(dialog.querySelector('script, iframe, object, embed')).toBeNull()
  expect(within(dialog).getByRole('link', { name: /Open in UNITBV/ }).getAttribute('href')).toBe(resourceUrl)
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  await user.click(within(row).getByRole('button', { name: 'Download: Course resource' }))
  expect(download).toHaveBeenCalledWith(expect.any(Blob), 'Notes.csv')
  expect(fetch).not.toHaveBeenCalled()
  for (const name of ['assignment.pdf', 'quiz.pdf', 'forum.pdf', 'folder.pdf']) expect(within(screen.getByText(name).closest('li')!).queryByRole('button', { name: /Preview:/ })).toBeNull()
})
it.each([
  ['Diagram.png', 'image/png', [137, 80, 78, 71, 13, 10, 26, 10]],
  ['Diagram.jpg', 'image/jpeg', [255, 216, 255]],
  ['Diagram.gif', 'image/gif', [...'GIF89a'].map(value => value.charCodeAt(0))],
  ['Diagram.webp', 'image/webp', [...'RIFFxxxxWEBP'].map(value => value.charCodeAt(0))],
])('previews safe %s bytes using a typed object URL and revokes it on close/unmount', async (name, mime, bytes) => {
  const create = vi.fn(() => 'blob:private-view'), revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL { static createObjectURL = create; static revokeObjectURL = revoke })
  const blob = new Blob([new Uint8Array(bytes)], { type: mime })
  const document = metadata(name, mime, blob.size); await storeDocuments([{ metadata: document, blob }])
  const view = viewer(document)
  const image = await screen.findByRole('img', { name })
  expect(image.getAttribute('src')).toBe('blob:private-view')
  expect(create.mock.calls[0][0].type).toBe(mime)
  fireEvent.load(image)
  view.unmount()
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:private-view')
  expect(fetch).not.toHaveBeenCalled()
})
it.each(['Material.docx', 'Material.pptx', 'Material.xlsx', 'Material.zip', 'Unsafe.html', 'Unsafe.svg'])('does not execute or pretend to render unsupported %s', async name => {
  const blob = new Blob(['<svg onload="alert(1)"><script>private()</script></svg>'])
  const document = metadata(name, 'application/octet-stream', blob.size); await storeDocuments([{ metadata: document, blob }])
  viewer(document)
  expect(await screen.findByText('Preview unavailable for this format')).toBeTruthy()
  expect(window.document.querySelector('iframe, object, embed, svg[onload], script')).toBeNull()
  expect((screen.getByRole('button', { name: i18n.t('documents.download') }) as HTMLButtonElement).disabled).toBe(false)
  expect(screen.getByRole('link', { name: /Open in UNITBV/ })).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
})
it('reports missing bytes and storage failures instead of re-downloading or reporting a successful preview', async () => {
  let view = viewer(metadata())
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('local copy is missing'))
  expect((screen.getByRole('button', { name: i18n.t('documents.download') }) as HTMLButtonElement).disabled).toBe(true)
  expect(fetch).not.toHaveBeenCalled(); view.unmount()
  vi.spyOn(storage, 'getDocumentBlob').mockRejectedValue(new Error('IndexedDB denied'))
  view = viewer(metadata())
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Document storage failed'))
  view.unmount()
})
it('rejects image/PDF masquerading HTML and incompatible MIME without putting its content in a renderer', async () => {
  const blob = new Blob(['<html><script>private()</script></html>'])
  await expect(validatePreviewBytes(blob, metadata('x.png', 'image/png', blob.size))).rejects.toThrow('viewer.invalidContent')
  await expect(validatePreviewBytes(blob, metadata('x.pdf', 'application/pdf', blob.size))).rejects.toThrow('viewer.invalidContent')
  expect(previewFormat('x.png', 'image/svg+xml').kind).toBe('none')
  expect(previewFormat('x.pdf', 'text/html').kind).toBe('none')
})
it('does not create a late object URL after unmount while the IndexedDB read is pending', async () => {
  let finish: (blob: Blob) => void = () => {}
  vi.spyOn(storage, 'getDocumentBlob').mockReturnValue(new Promise(resolve => { finish = resolve }))
  const create = vi.fn(), revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL { static createObjectURL = create; static revokeObjectURL = revoke })
  const view = viewer(metadata('Notes.png', 'image/png', 8))
  view.unmount(); finish(new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])]))
  await Promise.resolve(); await Promise.resolve()
  expect(create).not.toHaveBeenCalled(); expect(revoke).not.toHaveBeenCalled()
})
it('offers an explicit download route even without pairing, requires consent and never fetches automatically', async () => {
  course(); const row = screen.getByText('Course resource').closest('li')!
  expect(within(row).getByRole('link', { name: /Course resource/ })).toBeTruthy()
  await userEvent.setup().click(within(row).getByRole('button', { name: 'Download: Course resource' }))
  expect(await screen.findByRole('heading', { name: 'Download document to this browser' })).toBeTruthy()
  expect(screen.getByText(/Connect extension/)).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Download', exact: true }) as HTMLButtonElement).disabled).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
})
it('preserves Romanian actions and restores keyboard focus when the dialog is cancelled', async () => {
  const blob = new Blob(['Text local sigur']), document = metadata('Note.txt', 'text/plain', blob.size)
  await storeDocuments([{ metadata: document, blob }]); await i18n.changeLanguage('ro')
  course(); const user = userEvent.setup()
  const row = screen.getByText('Course resource').closest('li')!
  const button = await within(row).findByRole('button', { name: i18n.t('documents.previewFile', { name: 'Course resource' }) })
  expect(button.textContent).toContain('Vizualizează')
  await user.click(button)
  const dialog = await screen.findByRole('dialog', { name: 'Note.txt' })
  await within(dialog).findByText('Text local sigur')
  await user.click(screen.getByRole('button', { name: 'Ecran complet', exact: true }))
  expect(dialog.classList.contains('viewer-fullscreen')).toBe(true)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.document.activeElement).toBe(button)
})
it('decodes UTF-16 text with a BOM as plain text', () => {
  expect(decodePreviewText(new Uint8Array([255, 254, 65, 0, 66, 0]).buffer)).toBe('AB')
})
it('opens a stored PDF through the reusable modal and passes only IndexedDB bytes to the local PDF renderer', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
  const blob = new Blob(['%PDF-1.7\nsynthetic reader fixture']), document = metadata('Course.pdf', 'application/pdf', blob.size)
  await storeDocuments([{ metadata: document, blob }])
  viewer(document)
  expect(await screen.findByRole('button', { name: 'Zoom in' })).toBeTruthy()
  await waitFor(() => expect(getDocument).toHaveBeenCalled())
  const options = vi.mocked(getDocument).mock.calls[0][0]!
  expect(new TextDecoder().decode(options.data as Uint8Array)).toBe('%PDF-1.7\nsynthetic reader fixture')
  expect(options.url).toBeUndefined()
  expect(fetch).not.toHaveBeenCalled()
})
it('bounds large text previews and clearly reports truncation without changing stored bytes', async () => {
  const content = 'a'.repeat(TEXT_PREVIEW_LIMIT + 10), blob = new Blob([content])
  const document = metadata('Large.txt', 'text/plain', blob.size)
  await storeDocuments([{ metadata: document, blob }]); viewer(document)
  const text = await screen.findByLabelText('Local text content: Large.txt')
  expect(text.textContent!.length).toBe(TEXT_PREVIEW_LIMIT)
  expect(screen.getByText(i18n.t('documents.textTruncated'))).toBeTruthy()
  expect(await (await storage.getDocumentBlob(document.id))!.text()).toBe(content)
})
it('supports a student-uploaded CSV through the existing file manager and previews it without evaluating formulas', async () => {
  render(<MemoryRouter initialEntries={['/courses/databases']}><App /></MemoryRouter>)
  const user = userEvent.setup()
  const input = screen.getByLabelText('Upload documents') as HTMLInputElement
  await waitFor(() => expect(input.disabled).toBe(false))
  await user.upload(input, new File(['name,value\nstudent,=1+1'], 'My data.csv', { type: 'text/csv' }))
  const preview = await screen.findByRole('button', { name: 'Preview: My data.csv' })
  await user.click(preview)
  expect(await screen.findByLabelText('Local text content: My data.csv')).toHaveProperty('textContent', 'name,value\nstudent,=1+1')
  expect(fetch).not.toHaveBeenCalled()
})

it('toggles a full-viewport reader while preserving local and external actions', async () => {
  const user = userEvent.setup(), blob = new Blob(['local text'])
  const doc = metadata('Reader.txt', 'text/plain', blob.size)
  await storeDocuments([{ metadata: doc, blob }]); viewer(doc)
  await screen.findByLabelText('Local text content: Reader.txt')
  const dialog = screen.getByRole('dialog')
  expect(dialog.classList.contains('document-viewer')).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Fullscreen', exact: true }))
  expect(dialog.classList.contains('viewer-fullscreen')).toBe(true)
  expect(screen.getByRole('button', { name: 'Download file' })).toBeTruthy()
  expect(screen.getByRole('link', { name: /Open in UNITBV/ })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Exit fullscreen', exact: true }))
  expect(dialog.classList.contains('viewer-fullscreen')).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
})

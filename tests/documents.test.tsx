import { selectOption } from './selectHelper'
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import JSZip from 'jszip'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { courses } from '../src/data/mock'
import { courseKey } from '../src/data/catalogPreferences'
import { storeDocuments, listDocuments, getDocumentBlob, deleteDocument, closeDocumentStorage } from '../src/data/documentStorage'
import { createCourseZip } from '../src/documents/createZip'
import { safeFilename, uniqueFilename, MAX_ZIP_BYTES } from '../src/documents/files'
import * as files from '../src/documents/files'
import * as storage from '../src/data/documentStorage'
import * as zipBuilder from '../src/documents/createZip'
import type { CourseDocument, DocumentSection } from '../src/types/documents'

const mount = (path = '/courses/databases') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
function documentRow(id: string, course = courses[0], section: DocumentSection = 'general', name = 'notes.txt', content = 'Real local bytes') {
  const blob = new Blob([content], { type: 'text/plain' })
  const metadata: CourseDocument = { id, courseKey: courseKey(course), section, name, mime: 'text/plain', size: blob.size, origin: 'upload', createdAt: new Date().toISOString() }
  return { metadata, blob }
}

beforeEach(async () => {
  await i18nReady; localStorage.clear(); await i18n.changeLanguage('en')
  window.scrollTo = vi.fn()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('persists actual file bytes in IndexedDB across a connection reopen and deletes metadata and bytes atomically', async () => {
  const row = documentRow('file-1')
  await storeDocuments([row]); await closeDocumentStorage()
  expect(await listDocuments()).toEqual([row.metadata])
  expect(await (await getDocumentBlob(row.metadata.id))!.text()).toBe('Real local bytes')
  expect(localStorage.getItem('academic-hub-documents')).toBeNull()
  await deleteDocument(row.metadata.id)
  expect(await listDocuments()).toEqual([])
  expect(await getDocumentBlob(row.metadata.id)).toBeUndefined()
})

it('ZIPs contain only real bytes, correct course/section folders, safe unique filenames and no traversal paths', async () => {
  const rows = [documentRow('a', courses[0], 'courses', '../CON?.txt', 'first'),
    documentRow('b', courses[0], 'courses', '../CON?.txt', 'second'),
    documentRow('c', courses[1], 'seminars', 'Bilanț.txt', 'third')]
  await storeDocuments(rows)
  const missing = { ...rows[0].metadata, id: 'missing', name: 'missing.txt' }
  const progress: number[] = []
  const result = await createCourseZip(courses, [...rows.map(row => row.metadata), missing], getDocumentBlob, value => progress.push(value))
  const zip = await JSZip.loadAsync(result.bytes!)
  const names = Object.keys(zip.files).filter(name => !zip.files[name].dir)
  expect(names).toHaveLength(3)
  expect(names.some(name => name.split('/').includes('..'))).toBe(false)
  expect(names.filter(name => name.startsWith('Baze de date/Cursuri/'))).toHaveLength(2)
  expect(names).toContain('Contabilitate/Seminare/Bilanț.txt')
  expect(await zip.file('Contabilitate/Seminare/Bilanț.txt')!.async('string')).toBe('third')
  const content = await Promise.all(names.map(name => zip.file(name)!.async('string')))
  expect(content.sort()).toEqual(['first', 'second', 'third'])
  expect(result.missing).toEqual(['missing.txt'])
  expect(progress.at(-1)).toBe(100)
  expect(safeFilename('CON.txt')).toBe('_CON.txt')
  expect(safeFilename('..')).toBe('document')
  const used = new Set<string>()
  expect(uniqueFilename('A.txt', used)).toBe('A.txt')
  expect(uniqueFilename('a.txt', used)).toBe('a (2).txt')
})

it('no bytes means no ZIP; oversized selections are rejected', async () => {
  const missing = documentRow('missing').metadata
  expect((await createCourseZip(courses, [missing], async () => undefined, () => {})).bytes).toBeNull()
  const tooBig = { ...missing, size: MAX_ZIP_BYTES + 1 }
  await expect(createCourseZip(courses, [tooBig], async () => ({ size: tooBig.size } as Blob), () => {})).rejects.toThrow('documents.zipTooLarge')
})

it('uploads, previews text safely, restores after refresh and requires confirmation before deletion', async () => {
  const user = userEvent.setup()
  let view = mount()
  await waitFor(() => expect((screen.getByRole('button', { name: 'Upload documents' }) as HTMLButtonElement).disabled).toBe(false))
  await selectOption(user, screen.getByRole('combobox', { name: 'Upload section' }), 'labs')
  await user.upload(screen.getByLabelText('Upload documents'), new File(['<script>alert(1)</script>'], 'Lab.txt', { type: 'text/plain' }))
  await screen.findByText('Lab.txt')
  expect((await listDocuments())[0].section).toBe('labs')
  await user.click(screen.getByRole('button', { name: 'Preview: Lab.txt' }))
  const preview = screen.getByRole('dialog', { name: 'Lab.txt' })
  await within(preview).findByText('<script>alert(1)</script>')
  expect(preview.querySelector('script')).toBeNull()
  await user.click(within(preview).getByRole('button', { name: 'Close' }))
  view.unmount(); view = mount()
  await screen.findByText('Lab.txt')
  await user.click(screen.getByRole('button', { name: 'Delete: Lab.txt' }))
  expect(await listDocuments()).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(await listDocuments()).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Delete: Lab.txt' }))
  await user.click(screen.getByRole('button', { name: 'Delete file', exact: true }))
  await waitFor(async () => expect(await listDocuments()).toHaveLength(0))
  await waitFor(() => expect(screen.queryByText('Lab.txt')).toBeNull())
})

it('course ZIP, all courses ZIP and selected ZIP include exactly the requested documents', async () => {
  const rows = [documentRow('a', courses[0], 'general', 'A.txt', 'a'), documentRow('b', courses[1], 'assignments', 'B.txt', 'b')]
  await storeDocuments(rows)
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const user = userEvent.setup()
  const courseView = mount()
  await waitFor(() => expect((screen.getByRole('button', { name: 'Download course ZIP' }) as HTMLButtonElement).disabled).toBe(false))
  await user.click(screen.getByRole('button', { name: 'Download course ZIP' }))
  await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
  let zip = await JSZip.loadAsync(await download.mock.calls[0][0].arrayBuffer())
  expect(Object.keys(zip.files).filter(name => !zip.files[name].dir)).toEqual(['Baze de date/General/A.txt'])
  courseView.unmount()
  mount('/courses?source=all')
  await waitFor(() => expect((screen.getByRole('button', { name: 'Download all courses ZIP' }) as HTMLButtonElement).disabled).toBe(false))
  await user.click(screen.getByRole('button', { name: 'Download all courses ZIP' }))
  await waitFor(() => expect(download).toHaveBeenCalledTimes(2))
  zip = await JSZip.loadAsync(await download.mock.calls[1][0].arrayBuffer())
  expect(Object.keys(zip.files).filter(name => !zip.files[name].dir)).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Select and download' }))
  const dialog = screen.getByRole('dialog', { name: 'Select and download' })
  await user.click(within(dialog).getByRole('checkbox', { name: 'B.txt' }))
  await user.click(within(dialog).getByRole('button', { name: 'Download selected ZIP' }))
  await waitFor(() => expect(download).toHaveBeenCalledTimes(3))
  zip = await JSZip.loadAsync(await download.mock.calls[2][0].arrayBuffer())
  expect(Object.keys(zip.files).filter(name => !zip.files[name].dir)).toEqual(['Contabilitate/Teme/B.txt'])
})

it('empty download never triggers a download, invalid types are rejected, and failed download initiation is reported', async () => {
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => { throw new Error('Blocked') })
  const user = userEvent.setup({ applyAccept: false })
  mount()
  await waitFor(() => expect((screen.getByRole('button', { name: 'Download course ZIP' }) as HTMLButtonElement).disabled).toBe(false))
  await user.click(screen.getByRole('button', { name: 'Download course ZIP' }))
  await screen.findByText(/No empty archive was created/)
  expect(download).not.toHaveBeenCalled()
  await user.upload(screen.getByLabelText('Upload documents'), new File(['<svg/>'], 'unsafe.svg', { type: 'image/svg+xml' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Unsupported file type')
  expect(await listDocuments()).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Add demo TXT file' }))
  await screen.findByText('Ghid demonstrativ.txt')
  await user.click(screen.getByRole('button', { name: 'Download course ZIP' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('The download could not be initiated'))
})

it('the document workspace and ZIP controls switch to Romanian without changing filenames', async () => {
  await storeDocuments([documentRow('a', courses[0], 'seminars', 'Original name.txt')])
  const user = userEvent.setup()
  mount()
  await screen.findByText('Original name.txt')
  await selectOption(user, screen.getByRole('combobox', { name: 'Interface language' }), 'ro')
  expect(screen.getByRole('button', { name: 'Descarcă materia ZIP' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Previzualizează: Original name.txt' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: /Seminare/ })).toBeTruthy()
})

it('storage write failures are reported and do not create phantom document rows', async () => {
  const user = userEvent.setup()
  mount()
  await waitFor(() => expect((screen.getByRole('button', { name: 'Upload documents' }) as HTMLButtonElement).disabled).toBe(false))
  vi.spyOn(storage, 'storeDocuments').mockRejectedValue(new DOMException('Quota exceeded', 'QuotaExceededError'))
  await user.upload(screen.getByLabelText('Upload documents'), new File(['bytes'], 'Notes.txt', { type: 'text/plain' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Document storage failed'))
  expect(await listDocuments()).toHaveLength(0)
})

it('image previews use typed object URLs and revoke them when closed', async () => {
  const create = vi.fn(() => 'blob:local-image'), revoke = vi.fn()
  class TestURL extends URL { static createObjectURL = create; static revokeObjectURL = revoke }
  vi.stubGlobal('URL', TestURL)
  const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' })
  await storeDocuments([{ metadata: { ...documentRow('image').metadata, name: 'Diagram.png', mime: 'image/png', size: blob.size }, blob }])
  const user = userEvent.setup()
  mount()
  await screen.findByText('Diagram.png')
  await user.click(screen.getByRole('button', { name: 'Preview: Diagram.png' }))
  const image = await screen.findByRole('img', { name: 'Diagram.png' })
  expect(image.getAttribute('src')).toBe('blob:local-image')
  expect(create.mock.calls[0][0].type).toBe('image/png')
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(revoke).toHaveBeenCalledWith('blob:local-image')
})

it('every catalog card has a course-only ZIP button and verified file count, with no navigation on download', async () => {
  await storeDocuments([documentRow('a', courses[0], 'courses', 'A.txt', 'a'), documentRow('b', courses[1], 'seminars', 'B.txt', 'b')])
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const user = userEvent.setup()
  mount('/courses?source=all')
  expect(screen.getAllByRole('button', { name: 'Download all (.ZIP)', exact: true })).toHaveLength(4)
  const card = screen.getByRole('link', { name: 'Open course: Baze de date' }).closest('article')!
  const button = within(card).getByRole('button', { name: 'Download all (.ZIP)', exact: true })
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
  expect(within(card).getByText('1 available file')).toBeTruthy()
  expect(button.closest('a')).toBeNull()
  button.focus()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
  const zip = await JSZip.loadAsync(await download.mock.calls[0][0].arrayBuffer())
  expect(Object.keys(zip.files).filter(name => !zip.files[name].dir)).toEqual(['Baze de date/Cursuri/A.txt'])
  expect(screen.getByRole('heading', { level: 1, name: 'My courses' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Download all courses ZIP' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Select and download' })).toBeTruthy()
  await selectOption(user, screen.getByRole('combobox', { name: 'Interface language' }), 'ro')
  expect(within(card).getByRole('button', { name: 'Descarcă tot (.ZIP)', exact: true })).toBeTruthy()
  expect(within(card).getByText('1 fișier disponibil')).toBeTruthy()
})

it('cards with no actual downloadable bytes show zero and disable the ZIP button', async () => {
  const row = documentRow('broken')
  await storeDocuments([{ ...row, metadata: { ...row.metadata, size: row.blob.size + 1 } }])
  mount('/courses?source=all')
  const card = screen.getByRole('link', { name: 'Open course: Baze de date' }).closest('article')!
  await within(card).findByText('0 available files')
  expect((within(card).getByRole('button', { name: 'Download all (.ZIP)' }) as HTMLButtonElement).disabled).toBe(true)
  expect(within(card).getByText(/Upload documents from the course page/)).toBeTruthy()
})

it('the active card shows ZIP progress and repeated clicks are disabled', async () => {
  await storeDocuments([documentRow('a')])
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  const original = zipBuilder.createCourseZip
  const builder = vi.spyOn(zipBuilder, 'createCourseZip').mockImplementation(async (...args) => {
    args[3](25)
    await pending
    return original(...args)
  })
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const user = userEvent.setup()
  mount('/courses?source=all')
  const card = screen.getByRole('link', { name: 'Open course: Baze de date' }).closest('article')!
  const button = within(card).getByRole('button', { name: 'Download all (.ZIP)' }) as HTMLButtonElement
  await waitFor(() => expect(button.disabled).toBe(false))
  await user.click(button)
  await waitFor(() => expect(button.textContent).toContain('25%'))
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  await user.click(button)
  expect(builder).toHaveBeenCalledTimes(1)
  release()
  await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(button.disabled).toBe(false))
})

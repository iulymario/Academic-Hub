// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { webcrypto } from 'node:crypto'
import { render, cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ExtensionDocumentImport from '../src/components/documents/ExtensionDocumentImport'
import App from '../src/App'
import { importBrowserCourses } from '../src/data/browserCourseImport'
import { sha256, saveUNITBVDocument } from '../src/documents/unitbvDocuments'
import { listDocuments } from '../src/data/documentStorage'
import * as bridge from '../src/providers/extensionBridge'
import i18n, { i18nReady } from '../src/i18n'

const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239'
const resourceUrl = 'https://elearning.unitbv.ro/mod/resource/view.php?id=82'
const record = { title: 'Etica în afaceri', url: courseUrl, source: 'unitbv-visible-dom' }
const sections = [{ id: 'id:44', title: 'General', position: 0, activities: [
  { title: 'Introducere', type: 'file', url: resourceUrl },
  { title: 'Temă', type: 'assignment', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=83' },
] }]
const transfer = { extension: 'a'.repeat(32), code: '12345678-1234-1234-1234-123456789abc', kind: 'document' as const }
const content = '%PDF-test fixture'
beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); vi.stubGlobal('crypto', webcrypto); window.scrollTo = vi.fn() })
afterEach(() => { window.dispatchEvent(new Event('unload')); cleanup(); document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules() })
async function prepared() {
  importBrowserCourses([record], localStorage)
  importBrowserCourses([{ ...record, sections }], localStorage)
  const blob = new Blob([content], { type: 'application/pdf' })
  const manifest = { courseId: '239', courseUrl, resourceUrl, sectionId: 'id:44', sectionTitle: 'General', name: 'Introducere.pdf', mime: 'application/pdf', size: blob.size, sha256: await sha256(await blob.arrayBuffer()) }
  return { manifest, blob }
}
it('shows file-only popup actions in both languages and separates Downloading, verified staging and actual local save', async () => {
  document.body.innerHTML = readFileSync('extension/popup.html', 'utf8').match(/<body>([\s\S]*?)<\/body>/)![1]
  const sendMessage = vi.fn(async ({ type }: { type: string }) => type === 'state' ? { ok: true, courses: [{ ...record, sections }] } :
    type === 'documentStart' ? { ok: true, job: { id: 'job', state: 'downloading', received: 10, total: 100 } } :
      type === 'documentState' ? { ok: true, job: { id: 'job', state: 'ready', received: 100, total: 100 } } : { ok: true })
  vi.stubGlobal('chrome', { runtime: { sendMessage }, storage: { local: { get: vi.fn(async () => ({ language: 'en' })), set: vi.fn(async () => {}) } } })
  await import('../extension/popup.js')
  const user = userEvent.setup()
  expect(screen.getAllByRole('button', { name: /Download document:/ })).toHaveLength(1)
  expect(screen.queryByRole('button', { name: /Download document: Temă/ })).toBeNull()
  await user.selectOptions(document.getElementById('language')!, 'ro')
  expect(screen.getByRole('button', { name: 'Descarcă documentul: Introducere' })).toBeTruthy()
  await user.selectOptions(document.getElementById('language')!, 'en')
  await user.click(screen.getByRole('button', { name: 'Download document: Introducere' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'documentStart', courseUrl, resourceUrl })
  expect(document.getElementById('documentStatus')!.textContent).toBe('Downloading')
  expect((screen.getByRole('button', { name: 'Download document: Introducere' }) as HTMLButtonElement).disabled).toBe(true)
  await waitFor(() => expect(document.getElementById('documentStatus')!.textContent).toContain('awaiting local save'))
  expect(document.getElementById('documentStatus')!.textContent).not.toContain('Downloaded')
  await user.click(screen.getByRole('button', { name: 'Save to Academic Hub' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'documentImport', jobId: 'job', origin: 'http://localhost:5173' })
})
it('requires explicit website review and consent before any bytes transfer, verifies the file and saves locally', async () => {
  const { manifest } = await prepared()
  const request = vi.spyOn(bridge, 'requestExtensionDocument').mockImplementation(async (_, type) =>
    type === 'documentChunk' ? { ok: true, offset: 0, nextOffset: content.length, base64: btoa(content) } : { ok: true, manifest })
  render(<MemoryRouter><ExtensionDocumentImport transfer={transfer} /></MemoryRouter>)
  const user = userEvent.setup()
  expect(request).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Review document' }))
  expect(request).toHaveBeenCalledExactlyOnceWith(transfer, 'documentReview')
  const save = screen.getByRole('button', { name: 'Confirm and save locally' }) as HTMLButtonElement
  expect(save.disabled).toBe(true)
  await user.click(screen.getByRole('checkbox'))
  await user.click(save)
  await screen.findByText('The document is saved locally and available for download and ZIP.')
  expect(request.mock.calls.map(call => call[1])).toEqual(['documentReview', 'documentAuthorize', 'documentChunk', 'documentComplete'])
  expect(await listDocuments()).toHaveLength(1)
})
it('cancels an in-flight website transfer without storing partial bytes', async () => {
  const { manifest } = await prepared()
  let finish: (value: any) => void = () => {}
  const request = vi.spyOn(bridge, 'requestExtensionDocument').mockImplementation(async (_, type) =>
    type === 'documentChunk' ? new Promise(resolve => { finish = resolve }) : { ok: true, manifest })
  render(<MemoryRouter><ExtensionDocumentImport transfer={transfer} /></MemoryRouter>)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Review document' }))
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Confirm and save locally' }))
  await waitFor(() => expect(request).toHaveBeenCalledWith(transfer, 'documentChunk', { offset: 0 }))
  await user.click(screen.getByRole('button', { name: 'Cancel transfer' }))
  finish({ ok: true, offset: 0, nextOffset: content.length, base64: btoa(content) })
  await screen.findByText('Transfer cancelled. No file was saved.')
  expect(await listDocuments()).toHaveLength(0)
  expect(request.mock.calls.map(call => call[1])).not.toContain('documentComplete')
})
it('updates the imported activity status after a local save, retains it after remount and supports Romanian', async () => {
  const { manifest, blob } = await prepared()
  let view = render(<MemoryRouter initialEntries={['/courses/unitbv-visible-239']}><App /></MemoryRouter>)
  expect(await screen.findByText('Not downloaded')).toBeTruthy()
  await saveUNITBVDocument(manifest, blob)
  expect(await screen.findByText('Downloaded')).toBeTruthy()
  view.unmount()
  await i18n.changeLanguage('ro')
  view = render(<MemoryRouter initialEntries={['/courses/unitbv-visible-239']}><App /></MemoryRouter>)
  expect(await screen.findByText('Descărcat')).toBeTruthy()
  expect(screen.getByText('UNITBV · salvat local', { exact: false })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Descarcă materia ZIP' })).toBeTruthy()
  view.unmount()
})

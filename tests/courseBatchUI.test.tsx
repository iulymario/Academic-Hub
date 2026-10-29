// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { render, cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import CourseBatchDownload from '../src/components/documents/CourseBatchDownload'
import { importBrowserCourses } from '../src/data/browserCourseImport'
import { storeDocuments } from '../src/data/documentStorage'
import { rememberExtension, pairedExtension } from '../src/providers/extensionBridge'
import * as runner from '../src/documents/courseBatch'
import type { BatchReport } from '../src/documents/courseBatch'
import * as files from '../src/documents/files'
import i18n, { i18nReady } from '../src/i18n'

const record = { title: 'Etica în afaceri', url: 'https://elearning.unitbv.ro/course/view.php?id=239', source: 'unitbv-visible-dom' }
const resourceUrl = 'https://elearning.unitbv.ro/mod/resource/view.php?id=82'
const sections = [{ id: 'id:44', title: 'General', position: 0, activities: [{ title: 'Introducere', type: 'file', url: resourceUrl }] }]
const report: BatchReport = { stage: 'finished', completed: 1, total: 1, bytes: 0, downloaded: 0, reused: 0, failures: 0, title: '', failed: [], documentIds: ['my-upload'], cancelled: false }
beforeEach(async () => {
  localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); window.scrollTo = vi.fn(); vi.stubGlobal('crypto', webcrypto)
  importBrowserCourses([record], localStorage); importBrowserCourses([{ ...record, sections }], localStorage)
  await storeDocuments([{ metadata: { id: 'my-upload', courseKey: 'unitbv-browser:unitbv-visible-239', section: 'seminars', origin: 'upload', name: 'notes.txt', mime: 'text/plain', size: 5, createdAt: '2026-01-01' }, blob: new Blob(['local']) }])
})
afterEach(() => { window.dispatchEvent(new Event('unload')); cleanup(); document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules() })
const mount = () => render(<MemoryRouter><CourseBatchDownload courseId="239" /></MemoryRouter>)
it('opens a genuine course-scoped confirmation from the card without navigating to details or initiating downloads', async () => {
  const run = vi.spyOn(runner, 'runCourseBatch')
  render(<MemoryRouter initialEntries={['/courses']}><App /></MemoryRouter>)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Download all (.ZIP): Etica în afaceri' }))
  expect(await screen.findByRole('heading', { name: 'Download course ZIP' })).toBeTruthy()
  expect(run).not.toHaveBeenCalled()
  expect((screen.getByRole('button', { name: 'Download all (.ZIP)' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(/previously synchronized metadata and may be incomplete/)).toBeTruthy()
})
it('retains a prominent batch button on the details page alongside the existing local course ZIP action', async () => {
  render(<MemoryRouter initialEntries={['/courses/unitbv-visible-239']}><App /></MemoryRouter>)
  expect(await screen.findByRole('button', { name: 'Download all (.ZIP): Etica în afaceri' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Download course ZIP' })).toBeTruthy()
})
it('requires consent, reports restricted files and waits for a second explicit choice before issuing a partial ZIP', async () => {
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const run = vi.spyOn(runner, 'runCourseBatch').mockResolvedValue({ ...report, failures: 1, failed: [{ title: 'Restricted resource', resourceUrl, error: 'batchDownload.errors.documentRestricted' }] })
  rememberExtension('a'.repeat(32))
  mount(); const user = userEvent.setup()
  expect(run).not.toHaveBeenCalled()
  await user.click(screen.getByRole('checkbox', { name: /I may download these materials/ }))
  await user.click(screen.getByRole('button', { name: 'Download all (.ZIP)' }))
  const partial = await screen.findByRole('button', { name: 'Confirm and download partial ZIP' })
  expect(screen.getByText('Restricted resource')).toBeTruthy()
  expect(screen.getByText(/Access restricted/)).toBeTruthy()
  expect(download).not.toHaveBeenCalled()
  await user.click(partial)
  expect(download).toHaveBeenCalledExactlyOnceWith(expect.any(Blob), 'Etica în afaceri ZIP.zip')
  expect(screen.getByText(/Partial ZIP download requested after confirmation/)).toBeTruthy()
})
it('creates a complete ZIP after consent and refuses empty archives', async () => {
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  const run = vi.spyOn(runner, 'runCourseBatch').mockResolvedValue(report)
  let view = mount(); const user = userEvent.setup()
  await user.click(screen.getByRole('checkbox', { name: /I may download these materials/ }))
  await user.click(screen.getByRole('button', { name: 'Download all (.ZIP)' }))
  await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
  view.unmount(); download.mockClear(); run.mockResolvedValue({ ...report, documentIds: [] })
  view = mount()
  await user.click(screen.getByRole('checkbox', { name: /I may download these materials/ }))
  await user.click(screen.getByRole('button', { name: 'Download all (.ZIP)' }))
  await screen.findByRole('alert')
  expect(download).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Confirm and download partial ZIP' })).toBeNull()
  view.unmount()
})
it('keeps cancelled results partial and provides Romanian consent and feedback', async () => {
  await i18n.changeLanguage('ro')
  vi.spyOn(runner, 'runCourseBatch').mockResolvedValue({ ...report, stage: 'cancelled', cancelled: true })
  const download = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  mount(); const user = userEvent.setup()
  await user.click(screen.getByRole('checkbox', { name: /Am dreptul să descarc/ }))
  await user.click(screen.getByRole('button', { name: 'Descarcă tot (.ZIP)' }))
  expect(await screen.findByRole('button', { name: 'Confirmă și descarcă ZIP parțial' })).toBeTruthy()
  expect(download).not.toHaveBeenCalled()
  expect(screen.getByText(/Lot anulat. Fișierele deja salvate/)).toBeTruthy()
})
it('stores only a confirmed extension identifier for pairing, not credentials or a batch authorization token', () => {
  rememberExtension('invalid-id'); expect(pairedExtension()).toBeNull()
  rememberExtension('a'.repeat(32)); expect(pairedExtension()).toBe('a'.repeat(32))
  expect(localStorage.getItem('academic-hub-confirmed-extension-v1')).toBe('a'.repeat(32))
})
it('renders a pending popup request safely, preserves RO/EN and authorizes only on an explicit popup click', async () => {
  document.body.innerHTML = readFileSync('extension/popup.html', 'utf8').match(/<body>([\s\S]*?)<\/body>/)![1]
  const sendMessage = vi.fn(async ({ type }: { type: string }) => type === 'state' ? { ok: true, courses: [], batch: { id: 'batch-code', title: '<img src=x onerror=alert(1)>', courseId: '239', count: 2, origin: 'http://localhost:5173', state: 'pending' } } : { ok: true })
  vi.stubGlobal('chrome', { runtime: { sendMessage }, storage: { local: { get: vi.fn(async () => ({ language: 'en' })), set: vi.fn(async () => {}) } } })
  await import('../extension/popup.js')
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'state' })
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeTruthy()
  const user = userEvent.setup()
  await user.selectOptions(document.getElementById('language')!, 'ro')
  await user.click(screen.getByRole('button', { name: 'Autorizează fișierele acestei materii' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'batchApprove', id: 'batch-code' })
  expect(screen.getByText(/Autorizat. Revino la Academic Hub/)).toBeTruthy()
  expect(sendMessage.mock.calls.some(([message]) => message.type === 'documentStart')).toBe(false)
})

it('opens a folder-only confirmation and passes the restricted plan to the existing batch service', async () => {
  const folderUrl = 'https://elearning.unitbv.ro/mod/folder/view.php?id=28031'
  const fileUrl = 'https://elearning.unitbv.ro/pluginfile.php/100/mod_folder/content/0/Seminar.pdf'
  importBrowserCourses([{ ...record, sections: [{ ...sections[0], activities: [
    ...sections[0].activities,
    { title: 'Materiale Seminar Finante - IE', type: 'folder', url: folderUrl },
    { title: 'Seminar.pdf', type: 'file', url: fileUrl, parentFolderUrl: folderUrl },
  ] }] }], localStorage)
  const run = vi.spyOn(runner, 'runCourseBatch').mockResolvedValue({ ...report, documentIds: [] })
  render(<MemoryRouter><CourseBatchDownload courseId="239" folderUrl={folderUrl} /></MemoryRouter>)
  expect(run).not.toHaveBeenCalled()
  const user = userEvent.setup()
  await user.click(screen.getByRole('checkbox', { name: /I may download these materials/ }))
  await user.click(screen.getByRole('button', { name: 'Download all (.ZIP)' }))
  await waitFor(() => expect(run).toHaveBeenCalledOnce())
  expect(run.mock.calls[0][0].items.map(item => item.resourceUrl)).toEqual([fileUrl])
  expect(run.mock.calls[0][1].includeLocalUploads).toBe(false)
  expect(await screen.findByRole('alert')).toBeTruthy() // no invented/empty ZIP
})

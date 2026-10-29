// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { BROWSER_COURSES_KEY, browserCatalog, importBrowserCourses, readBrowserCourses, validateBrowserCourses } from '../src/data/browserCourseImport'
import { readExtensionTransfer } from '../src/providers/extensionBridge'
// The unpacked extension uses native ES modules and has no build dependency on the app.
import { hubSender, normalizeCourses } from '../extension/protocol.js'

const record = { title: 'Curs real afișat', professor: 'Profesor afișat', url: 'https://elearning.unitbv.ro/course/view.php?id=123', source: 'unitbv-visible-dom' }
const extension = 'a'.repeat(32), code = '12345678-1234-1234-1234-123456789abc'
beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('ro'); window.scrollTo = vi.fn(); window.history.replaceState(null, '', '/'); vi.stubGlobal('chrome', undefined) })
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren() })

it('validates course origin and path, strips surplus fields/URL parameters, and deduplicates stable Moodle IDs', () => {
  for (const validator of [validateBrowserCourses, normalizeCourses]) {
    expect(validator([{ ...record, url: record.url + '&extra=discard#fragment', unrelated: 'discard' }, record])).toEqual([record])
    for (const url of ['https://evil.example/course/view.php?id=123', 'https://elearning.unitbv.ro.evil.example/course/view.php?id=123', 'https://elearning.unitbv.ro/login/index.php?id=123', 'https://user:secret@elearning.unitbv.ro/course/view.php?id=123', record.url + '&id=456']) {
      expect(() => validator([{ ...record, url }])).toThrow()
    }
    expect(() => validator([{ ...record, title: '' }])).toThrow()
    expect(() => validator([{ ...record, source: 'demo' }])).toThrow()
    expect(() => validator([])).toThrow()
  }
})

it('binds external transfers to the exact loopback origin, review path, tab and lifetime', () => {
  const transfer = { origin: 'http://localhost:5173', tabId: 7, createdAt: 1000 }
  const sender = { url: 'http://localhost:5173/extension-import', origin: 'http://localhost:5173', tab: { id: 7 }, frameId: 0 }
  expect(hubSender(sender, transfer, 2000)).toBe(true)
  for (const override of [{ url: 'http://localhost:9000/extension-import' }, { url: 'https://evil.example/extension-import' }, { url: 'http://localhost:5173/courses' }, { tab: { id: 8 } }, { frameId: 2 }, { origin: 'https://evil.example' }]) expect(hubSender({ ...sender, ...override }, transfer, 2000)).toBe(false)
  expect(hubSender(sender, transfer, 601000)).toBe(false)
  expect(hubSender(sender, transfer, 0)).toBe(false)
  expect(readExtensionTransfer(`#extension=${extension}&transfer=${code}`)).toEqual({ extension, code })
  expect(readExtensionTransfer('#extension=bad&transfer=bad')).toBe(null)
})

it('stores browser metadata separately, survives reload, updates by ID, and preserves demo/preferences keys', () => {
  localStorage.setItem('academic-hub-elearning-v1', 'existing demo data')
  localStorage.setItem('academic-hub-catalog-v1', 'existing favorites')
  const first = importBrowserCourses([record], localStorage)
  expect(first.added).toBe(1)
  expect(importBrowserCourses([record], localStorage)).toMatchObject({ added: 0, updated: 0, unchanged: 1 })
  expect(importBrowserCourses([{ ...record, title: 'Titlu actualizat' }], localStorage)).toMatchObject({ added: 0, updated: 1 })
  const saved = readBrowserCourses(localStorage)
  expect(saved.snapshot.records).toHaveLength(1)
  expect(browserCatalog(saved.snapshot)[0]).toMatchObject({ id: 'unitbv-visible-123', title: 'Titlu actualizat', modules: [], sections: [], sourcePlatform: { id: 'unitbv-browser', mode: 'browser' } })
  expect(localStorage.getItem('academic-hub-elearning-v1')).toBe('existing demo data')
  expect(localStorage.getItem('academic-hub-catalog-v1')).toBe('existing favorites')
})

it('recovers valid metadata and backs up corrupted originals without reporting failed writes as success', () => {
  const raw = JSON.stringify({ version: 0, records: [record, { invalid: true }], importedAt: null })
  localStorage.setItem(BROWSER_COURSES_KEY, raw)
  expect(readBrowserCourses(localStorage)).toMatchObject({ warning: true, snapshot: { records: [record] } })
  importBrowserCourses([record], localStorage)
  expect(localStorage.getItem(`${BROWSER_COURSES_KEY}-recovery`)).toBe(raw)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota') })
  expect(() => importBrowserCourses([record], localStorage)).toThrow('extensionImport.storageError')
})

async function detect(html: string, pathname = '/my/') {
  vi.useFakeTimers()
  document.body.innerHTML = html
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  const script = readFileSync('extension/content-script.js', 'utf8')
  try {
    const result = new Function('location', `return (\n${script}\n)` )({ origin: 'https://elearning.unitbv.ro', pathname })
    await vi.advanceTimersByTimeAsync(3200)
    return await result
  } finally { vi.useRealTimers() }
}
it('reads only supported visible cards and visible teacher names, ignores hidden/incomplete entries, and preserves safe text', async () => {
  const result = await detect(`<div class="block_myoverview">
    <div class="dashboard-card"><a class="coursename" href="${record.url}&extra=discard"><span class="sr-only">Hidden label</span><span class="multiline">${record.title}</span></a><span class="teacher-name">${record.professor}</span></div>
    <div class="dashboard-card" hidden><a href="https://elearning.unitbv.ro/course/view.php?id=456">Hidden course</a></div>
    <div class="dashboard-card"><a href="https://evil.example/course/view.php?id=456">Wrong origin</a></div>
    <div class="dashboard-card"><a href="https://elearning.unitbv.ro/course/view.php?id=789">&lt;img src=x onerror=alert(1)&gt;</a></div></div>`)
  expect(result.courses).toEqual([record, { title: '<img src=x onerror=alert(1)>', url: 'https://elearning.unitbv.ro/course/view.php?id=789', source: 'unitbv-visible-dom' }])
  expect(result.skipped).toBe(1)
})
it('reports empty, unsupported and non-dashboard pages instead of manufacturing course data', async () => {
  expect(await detect('<div class="block_myoverview"></div>')).toMatchObject({ error: 'noCards' })
  expect(await detect('<main>Changed Moodle structure</main>')).toMatchObject({ error: 'unsupported' })
  expect(await detect('', '/course/view.php')).toEqual({ error: 'dashboardOnly' })
})

it('requires website review and consent, then immediately updates the catalog and preserves the result on remount in both languages', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', `/extension-import#extension=${extension}&transfer=${code}`)
  const sendMessage = vi.fn((_id, message, callback) => callback(message.type === 'result' ? { ok: true } : { ok: true, courses: [record] }))
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  let view = render(<MemoryRouter initialEntries={['/extension-import']}><App /></MemoryRouter>)
  expect(sendMessage).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Verifică lista din extensie' }))
  const confirm = screen.getByRole('button', { name: 'Confirmă importul' })
  expect((confirm as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('checkbox'))
  await user.click(confirm)
  expect(await screen.findByText('Import reușit: 1 cursuri noi, 0 actualizate, 0 neschimbate.')).toBeTruthy()
  await user.click(screen.getAllByRole('link', { name: 'Materiile mele' }).at(-1)!)
  expect(screen.getByRole('heading', { name: record.title })).toBeTruthy()
  const card = screen.getByRole('heading', { name: record.title }).closest('article')!
  // Phase 6.7 opens a scoped confirmation/resync page even before any local bytes exist.
  expect(within(card).getByRole('button', { name: /ZIP/ }).hasAttribute('disabled')).toBe(false)
  view.unmount()
  await i18n.changeLanguage('en')
  view = render(<MemoryRouter initialEntries={['/courses/unitbv-visible-123']}><App /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: record.title })).toBeTruthy()
  expect(screen.getByText(/No files or sections were imported/)).toBeTruthy()
  expect(screen.getByText(record.professor)).toBeTruthy()
  view.unmount()
})

it('shows unavailable extension errors without importing anything', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', `/extension-import#extension=${extension}&transfer=${code}`)
  render(<MemoryRouter initialEntries={['/extension-import']}><App /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Verifică lista din extensie' }))
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('extensia trebuie să fie activă'))
  expect(localStorage.getItem(BROWSER_COURSES_KEY)).toBe(null)
})

it('updates an already-open dashboard when the extension review tab saves metadata', async () => {
  render(<MemoryRouter><App /></MemoryRouter>)
  expect(screen.queryByRole('heading', { name: record.title })).toBe(null)
  act(() => {
    importBrowserCourses([record], localStorage)
    window.dispatchEvent(new StorageEvent('storage', { key: BROWSER_COURSES_KEY }))
  })
  expect(screen.getByRole('heading', { name: record.title })).toBeTruthy()
})

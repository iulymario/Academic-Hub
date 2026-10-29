import { MemoryRouter } from 'react-router-dom'
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { webcrypto } from 'node:crypto'
import { IDBObjectStore } from 'fake-indexeddb'
import AssignmentPreparation from '../src/components/assignments/AssignmentPreparation'
import BrowserSectionsView from '../src/components/ui/BrowserSectionsView'
import { DocumentProvider } from '../src/hooks/useDocuments'
import { assignmentIdentity, stageAssignmentFiles, validateDraftFile, MAX_DRAFT_FILE_BYTES, MAX_DRAFT_BYTES } from '../src/assignments/drafts'
import { assignmentDeadline } from '../src/assignments/deadline'
import { ASSIGNMENT_DB_NAME, loadAssignmentDraft, saveAssignmentDraft } from '../src/data/assignmentDraftStorage'
import { browserCatalog } from '../src/data/browserCourseImport'
import { courseKey } from '../src/data/catalogPreferences'
import JSZip from 'jszip'
import { listDocuments, storeDocuments } from '../src/data/documentStorage'
import { createCourseZip } from '../src/documents/createZip'
import * as filesModule from '../src/documents/files'
import i18n, { i18nReady } from '../src/i18n'

const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239'
const assignmentUrl = 'https://elearning.unitbv.ro/mod/assign/view.php?id=82'
const activity = { title: 'Proiect final.pdf', type: 'assignment', url: assignmentUrl }
const identity = assignmentIdentity(courseUrl, activity)
const file = (name = 'Project.pdf', content = '%PDF-1.7 local work') => new File([content], name, { type: 'application/pdf' })
const show = (item = activity, onClose = vi.fn()) => render(<AssignmentPreparation courseTitle="Etica în afaceri" courseUrl={courseUrl} activity={item} onClose={onClose} />)
async function select(selected = [file()]) {
  const input = screen.getByLabelText('Select local files') as HTMLInputElement
  await waitFor(() => expect(input.disabled).toBe(false))
  fireEvent.change(input, { target: { files: selected } })
  await waitFor(() => expect(screen.queryByText('Processing local draft…')).toBeNull())
}
async function save() {
  await userEvent.setup().click(screen.getByRole('button', { name: 'Save draft', exact: true }))
  await screen.findByText('Draft saved locally')
}
beforeEach(async () => {
  await i18nReady; await i18n.changeLanguage('en'); localStorage.clear()
  vi.stubGlobal('crypto', webcrypto); vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('stages multiple files, saves real bytes and restores them after remount without localStorage or network writes', async () => {
  const view = show()
  await select([file(), new File(['a,b\n1,2'], 'Data.csv', { type: 'text/csv' })])
  expect(screen.getByText('Project.pdf')).toBeTruthy(); expect(screen.getByText('Data.csv')).toBeTruthy()
  expect(await loadAssignmentDraft(identity)).toBeUndefined()
  expect(screen.getByText('Ready to open the UNITBV submission page')).toBeTruthy()
  await save()
  expect(screen.getByRole('link', { name: /Open submission in UNITBV/ }).getAttribute('href')).toBe(assignmentUrl)
  view.unmount(); show()
  await screen.findByText('Draft saved locally')
  expect(screen.getByText('Project.pdf')).toBeTruthy(); expect(screen.getByText('Data.csv')).toBeTruthy()
  const stored = await loadAssignmentDraft(identity)
  expect(stored?.courseId).toBe('239'); expect(stored?.assignmentId).toBe('82')
  expect(await stored!.files[0].blob.text()).toBe('%PDF-1.7 local work')
  expect(stored).not.toHaveProperty('submitted'); expect(stored).not.toHaveProperty('grade')
  expect(localStorage.length).toBe(0); expect(fetch).not.toHaveBeenCalled()
})

it('reselects files without duplicates and replaces changed bytes under the same draft identity', async () => {
  const initial = await stageAssignmentFiles([], [file(), file()])
  expect(initial).toHaveLength(1)
  const first = await saveAssignmentDraft(identity, initial, 0)
  const repeated = await stageAssignmentFiles(first.files, [file()])
  expect(repeated[0].id).toBe(first.files[0].id)
  const second = await saveAssignmentDraft(identity, repeated, first.revision)
  expect(second.id).toBe(first.id); expect(second.files).toHaveLength(1)
  const changed = await stageAssignmentFiles(second.files, [file('Project.pdf', 'updated work')])
  expect(changed).toHaveLength(1); expect(changed[0].sha256).not.toBe(first.files[0].sha256)
  await saveAssignmentDraft(identity, changed, second.revision)
  expect(await (await loadAssignmentDraft(identity))!.files[0].blob.text()).toBe('updated work')
})

it('supports explicit replacement, removal and saving an empty draft', async () => {
  show(); await select(); await save()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Replace Project.pdf' }))
  fireEvent.change(screen.getByLabelText('Choose replacement file'), { target: { files: [file('Replacement.pdf')] } })
  await screen.findByText('Replacement.pdf'); expect(screen.queryByText('Project.pdf')).toBeNull()
  await save()
  await user.click(screen.getByRole('button', { name: 'Remove Replacement.pdf' }))
  await user.click(screen.getByRole('button', { name: 'Save draft', exact: true }))
  await waitFor(async () => expect((await loadAssignmentDraft(identity))!.files).toHaveLength(0))
  expect(screen.getByText('No files selected')).toBeTruthy()
})

it.each(['evil.html', 'script.js', 'vector.svg', 'program.exe', '../escape.pdf', 'folder\\work.pdf', 'CON.pdf'])('rejects unsafe or unsupported file %s without reading or saving it', async name => {
  const bad = file(name)
  await expect(stageAssignmentFiles([], [bad])).rejects.toHaveProperty('key', 'assignments.invalidFile')
  expect(await loadAssignmentDraft(identity)).toBeUndefined()
})

it('rejects empty, oversized and active-MIME files with visible validation errors, retaining recoverable selections', async () => {
  show(); await select()
  await select([file('bad.html')])
  expect(screen.getByText('File validation error')).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain('bad.html')
  expect(screen.getByText('Project.pdf')).toBeTruthy()
  expect(() => validateDraftFile({ name: 'Big.pdf', size: MAX_DRAFT_FILE_BYTES + 1 })).toThrow('assignments.tooLarge')
  expect(() => validateDraftFile({ name: 'Empty.pdf', size: 0 })).toThrow('assignments.emptyFile')
  expect(() => validateDraftFile({ name: 'Disguised.pdf', size: 8, type: 'text/html' })).toThrow('assignments.invalidFile')
})

it('enforces application file-count/aggregate limits before hashing and clearly distinguishes unknown official limits', async () => {
  await expect(stageAssignmentFiles([], Array.from({ length: 21 }, (_, index) => file(`${index}.pdf`)))).rejects.toHaveProperty('key', 'assignments.tooMany')
  const huge = Array.from({ length: 3 }, (_, index) => file(`${index}.pdf`))
  for (const value of huge) Object.defineProperty(value, 'size', { value: MAX_DRAFT_FILE_BYTES })
  expect(3 * MAX_DRAFT_FILE_BYTES).toBeGreaterThan(MAX_DRAFT_BYTES)
  await expect(stageAssignmentFiles([], huge)).rejects.toHaveProperty('key', 'assignments.totalTooLarge')
  show()
  expect(screen.getByText(/Official file formats, file counts and size limits are unverified/)).toBeTruthy()
  expect(screen.getByText(/Academic Hub limits only: 50 MiB per file, 100 MiB per draft, up to 20 files/)).toBeTruthy()
})

it.each([undefined, 'https://evil.example/mod/assign/view.php?id=82', 'https://elearning.unitbv.ro/mod/resource/view.php?id=82', 'https://elearning.unitbv.ro/mod/assign/view.php', 'https://elearning.unitbv.ro/mod/assign/view.php?id=82&id=83', 'https://user:password@elearning.unitbv.ro/mod/assign/view.php?id=82'])('blocks missing/invalid/non-assignment URLs: %s', async url => {
  show({ ...activity, url } as typeof activity)
  expect(screen.getByRole('alert').textContent).toContain('assignment URL is missing or invalid')
  expect(screen.queryByRole('link')).toBeNull()
  expect((screen.getByRole('button', { name: 'Open submission in UNITBV' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByLabelText('Select local files') as HTMLInputElement).disabled).toBe(true)
})

it('requires a genuine course ID and rejects non-assignment activity identities', async () => {
  expect(() => assignmentIdentity('https://elearning.unitbv.ro/my/', activity)).toThrow('assignments.invalidCourse')
  expect(() => assignmentIdentity(courseUrl, { ...activity, type: 'file' })).toThrow('assignments.invalidLink')
  expect(() => assignmentIdentity(courseUrl, { ...activity, type: 'quiz' })).toThrow('assignments.invalidLink')
  expect(assignmentIdentity(courseUrl, activity).id).toBe('unitbv:239:assign:82')
})

it('isolates drafts between assignments and courses and excludes them from course document/ZIP queries', async () => {
  const files = await stageAssignmentFiles([], [file()])
  await saveAssignmentDraft(identity, files, 0)
  expect(await loadAssignmentDraft(assignmentIdentity(courseUrl, { ...activity, url: assignmentUrl.replace('82', '83') }))).toBeUndefined()
  expect(await loadAssignmentDraft(assignmentIdentity(courseUrl.replace('239', '240'), activity))).toBeUndefined()
  const documents = await listDocuments(); expect(documents).toEqual([])
  const courses = browserCatalog({ version: 1, importedAt: null, records: [{ title: 'Etica în afaceri', url: courseUrl, source: 'unitbv-visible-dom' }] })
  const zip = await createCourseZip(courses, documents, async () => undefined, () => {})
  expect(zip.bytes).toBeNull()
  const resource = new Blob(['separate course resource'])
  await storeDocuments([{ metadata: { id: 'resource', courseKey: courseKey(courses[0]), origin: 'upload', name: 'Resource.txt', mime: 'text/plain', size: resource.size, section: 'general', createdAt: new Date().toISOString() }, blob: resource }])
  const withResource = await createCourseZip(courses, await listDocuments(), async () => resource, () => {})
  const archive = await JSZip.loadAsync(withResource.bytes!)
  expect(Object.keys(archive.files).some(name => name.endsWith('Resource.txt'))).toBe(true)
  expect(Object.keys(archive.files).some(name => name.endsWith('Project.pdf'))).toBe(false)
})

it('detects concurrent stale writes and keeps the last valid persisted draft', async () => {
  const initial = await stageAssignmentFiles([], [file()])
  await saveAssignmentDraft(identity, initial, 0)
  await expect(saveAssignmentDraft(identity, await stageAssignmentFiles([], [file('Other.pdf')]), 0)).rejects.toHaveProperty('key', 'assignments.conflict')
  expect((await loadAssignmentDraft(identity))!.files[0].name).toBe('Project.pdf')
})

it('keeps a saved draft intact when a storage write fails', async () => {
  const initial = await stageAssignmentFiles([], [file()])
  await saveAssignmentDraft(identity, initial, 0)
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError') })
  await expect(saveAssignmentDraft(identity, [], 1)).rejects.toBeTruthy()
  put.mockRestore()
  expect((await loadAssignmentDraft(identity))!.files[0].name).toBe('Project.pdf')
})

it('shows storage failures, retains selected files and never reports fake save success', async () => {
  show(); await select()
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new DOMException('Quota', 'QuotaExceededError') })
  await userEvent.setup().click(screen.getByRole('button', { name: 'Save draft', exact: true }))
  expect((await screen.findByRole('alert')).textContent).toContain('could not be read or saved')
  expect(screen.getByText('Project.pdf')).toBeTruthy()
  expect(screen.queryByText('Draft saved locally')).toBeNull()
  put.mockRestore(); await save()
})

it('does not overwrite incompatible stored records', async () => {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(ASSIGNMENT_DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
  })
  const damaged = { ...identity, version: 99, files: ['recoverable original marker'] }
  await new Promise<void>((resolve, reject) => { const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(damaged); tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error) })
  await expect(loadAssignmentDraft(identity)).rejects.toHaveProperty('key', 'assignments.corrupt')
  await expect(saveAssignmentDraft(identity, [], 0)).rejects.toHaveProperty('key', 'assignments.corrupt')
  const persisted = await new Promise(resolve => { const request = db.transaction('drafts').objectStore('drafts').get(identity.id); request.onsuccess = () => resolve(request.result) })
  expect(persisted).toEqual(damaged); db.close()
})

it('rejects inconsistent byte hashes rather than persisting corrupt draft bytes', async () => {
  const staged = await stageAssignmentFiles([], [file()])
  staged[0].blob = new Blob(['X'.repeat(staged[0].size)])
  await expect(saveAssignmentDraft(identity, staged, 0)).rejects.toHaveProperty('key', 'assignments.corrupt')
  expect(await loadAssignmentDraft(identity)).toBeUndefined()
})

it.each(['en', 'ro'])('formats explicit deadlines in %s, retains source titles and warns without claiming closure', async language => {
  await i18n.changeLanguage(language)
  show({ ...activity, deadlineText: '2020-01-02T21:59:00Z' } as typeof activity)
  const locale = language === 'ro' ? 'ro-RO' : 'en-GB'
  const expected = new Intl.DateTimeFormat(locale, { timeZone: 'Europe/Bucharest', dateStyle: 'medium', timeStyle: 'short' }).format(new Date('2020-01-02T21:59:00Z'))
  expect(screen.getByText(expected)).toBeTruthy()
  expect(screen.getByText('Etica în afaceri')).toBeTruthy(); expect(screen.getByText('Proiect final.pdf')).toBeTruthy()
  expect(screen.getByText(i18n.t('assignments.pastDeadline'))).toBeTruthy()
  expect(screen.getByText(i18n.t('assignments.localOnly'))).toBeTruthy()
})

it('retains ambiguous deadline text exactly, handles absent dates, and never guesses timezones or invalid dates', () => {
  expect(assignmentDeadline(undefined).past).toBe(false)
  expect(assignmentDeadline('2026-02-30T12:00:00Z')).toEqual({ past: false })
  expect(assignmentDeadline('2026-10-20T23:59:00')).toEqual({ past: false })
  expect(assignmentDeadline('Due: 2020-01-01', new Date('2026-10-20T10:00:00Z'))).toEqual({ value: '2020-01-01', dateOnly: true, past: true })
  expect(assignmentDeadline('Termen: 20 octombrie 2020, 23:59', new Date('2026-10-20T10:00:00Z')).past).toBe(true)
  const text = 'Termen: după prezentarea proiectului'
  show({ ...activity, deadlineText: text } as typeof activity)
  expect(screen.getByText(text)).toBeTruthy(); expect(screen.getByText(/original deadline text is preserved/)).toBeTruthy()
})

it('adds preparation only to actual assignments, preserves original external links and restores keyboard focus on Escape', async () => {
  const sections = [{ id: 'id:1', title: 'General', activities: [activity, { title: 'Document.pdf', type: 'file', url: 'https://elearning.unitbv.ro/mod/resource/view.php?id=83' }, { title: 'Quiz', type: 'quiz', url: 'https://elearning.unitbv.ro/mod/quiz/view.php?id=84' }] }]
  const before = JSON.stringify(sections)
  render(<MemoryRouter><DocumentProvider><BrowserSectionsView courseKey="unitbv-browser:unitbv-visible-239" courseTitle="Etica în afaceri" courseUrl={courseUrl} sections={sections} /></DocumentProvider></MemoryRouter>)
  const buttons = screen.getAllByRole('button', { name: /^Prepare submission:/ }); expect(buttons).toHaveLength(1)
  const user = userEvent.setup(); await user.click(buttons[0]); await screen.findByText('No files selected')
  expect(within(screen.getByRole('dialog')).getByText('Proiect final.pdf')).toBeTruthy()
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeNull(); expect(document.activeElement).toBe(buttons[0])
  expect(JSON.stringify(sections)).toBe(before); expect(fetch).not.toHaveBeenCalled()
})

it('downloads only an explicit local draft copy without provider, extension or network calls', async () => {
  const download = vi.spyOn(filesModule, 'downloadBlob').mockImplementation(() => {})
  show(); await select(); await save()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Download local draft copy: Project.pdf' }))
  expect(download).toHaveBeenCalledOnce()
  expect(await download.mock.calls[0][0].text()).toBe('%PDF-1.7 local work')
  expect(download.mock.calls[0][1]).toBe('Project.pdf'); expect(fetch).not.toHaveBeenCalled()
})

it('asks before discarding unsaved changes and keeps the saved version when cancelled', async () => {
  const close = vi.fn(); show(activity, close); await select()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(confirm).toHaveBeenCalled(); expect(close).not.toHaveBeenCalled()
  confirm.mockReturnValue(true)
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(close).toHaveBeenCalledOnce(); expect(await loadAssignmentDraft(identity)).toBeUndefined()
})

it('keeps pending read results from changing an already closed preparation dialog', async () => {
  const storage = await import('../src/data/assignmentDraftStorage')
  let finish: (value: undefined) => void = () => {}
  vi.spyOn(storage, 'loadAssignmentDraft').mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const view = show(); expect(screen.getByText('Loading local draft…')).toBeTruthy()
  view.unmount(); finish(undefined)
  expect(screen.queryByRole('dialog')).toBeNull(); expect(fetch).not.toHaveBeenCalled()
})

it('allows only one save while work is pending and displays Romanian draft controls', async () => {
  await i18n.changeLanguage('ro'); show()
  await waitFor(() => expect((screen.getByLabelText('Selectează fișiere locale') as HTMLInputElement).disabled).toBe(false))
  fireEvent.change(screen.getByLabelText('Selectează fișiere locale'), { target: { files: [file()] } })
  await screen.findByText('Project.pdf')
  const button = screen.getByRole('button', { name: 'Salvează ciorna', exact: true })
  const storage = await import('../src/data/assignmentDraftStorage'), original = storage.saveAssignmentDraft
  let proceed: () => void = () => {}
  const pause = new Promise<void>(resolve => { proceed = resolve })
  const save = vi.spyOn(storage, 'saveAssignmentDraft').mockImplementation(async (...args) => { await pause; return original(...args) })
  fireEvent.click(button); fireEvent.click(button)
  expect((button as HTMLButtonElement).disabled).toBe(true); expect(save).toHaveBeenCalledOnce()
  expect(screen.getByText('Se procesează ciorna locală…')).toBeTruthy()
  proceed(); await screen.findByText('Ciornă salvată local')
  expect(screen.getByRole('link', { name: /Deschide predarea în UNITBV/ }).getAttribute('href')).toBe(assignmentUrl)
})

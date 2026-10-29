// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { selectOption } from './selectHelper'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import Select from '../src/components/ui/Select'
import Modal from '../src/components/ui/Modal'
import TimePicker from '../src/components/ui/TimePicker'
import StudyPlanner from '../src/pages/StudyPlanner'
import CourseBatchDownload from '../src/components/documents/CourseBatchDownload'
import { DocumentProvider } from '../src/hooks/useDocuments'
import { useState } from 'react'
import { BROWSER_COURSES_KEY, browserCatalog, importBrowserCourses, readBrowserCourses, validateBrowserCourses } from '../src/data/browserCourseImport'
import { courseSource } from '../src/data/provenance'
import { courses as fixtures } from '../src/data/mock'
import { getDocumentBlob, storeDocuments } from '../src/data/documentStorage'
import { courseKey } from '../src/data/catalogPreferences'
import { resourceAvailability } from '../src/documents/resourceAvailability'
import * as batch from '../src/documents/courseBatch'
import * as files from '../src/documents/files'
import i18n, { i18nReady } from '../src/i18n'

const url = 'https://elearning.unitbv.ro/course/view.php?id=1735'
const fileUrl = 'https://elearning.unitbv.ro/mod/resource/view.php?id=900'
const folderUrl = 'https://elearning.unitbv.ro/mod/folder/view.php?id=28031'
const childUrl = 'https://elearning.unitbv.ro/pluginfile.php/123/mod_folder/content/0/Notes.pdf'
const activity = { title: 'Actual notes', type: 'file' as const, url: fileUrl }
const child = { title: 'Folder PDF', type: 'file' as const, url: childUrl, parentFolderUrl: folderUrl }
const record = { title: fixtures[0].title, professor: 'Observed professor', url, source: 'unitbv-visible-dom' as const,
  sections: [{ id: 'id:1', title: 'General', position: 0, activities: [activity, { title: 'Folder', type: 'folder' as const, url: folderUrl }, child] }] }
const key = 'unitbv-browser:unitbv-visible-1735'
const metadata = { id: 'local-one', courseKey: key, origin: 'unitbv' as const, resourceId: fileUrl, name: 'Notes.txt', mime: 'text/plain', size: 4, section: 'general' as const, createdAt: '2026-10-15' }
const mount = (path = '/courses') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
const seed = () => importBrowserCourses([record], localStorage, { allowNewSynchronized: true })
beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('en'); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('defaults to verified courses; four canonical choices have accurate counts and keep same-name fixtures separate', async () => {
  seed(); mount(); const user = userEvent.setup()
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
  expect(screen.getByText('Observed professor')).toBeTruthy()
  const source = screen.getByRole('combobox', { name: 'Source' }); source.focus(); await user.keyboard('{Enter}')
  expect(screen.getAllByRole('option').map(item => item.textContent)).toEqual(['UNITBV – Real courses (1)', 'Demo – Fictional courses (4)', 'Unknown / Legacy (0)', 'All courses (5)'])
  await user.keyboard('{Escape}'); expect(document.activeElement).toBe(source)
  await selectOption(user, source, 'all'); expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5)
  await selectOption(user, source, 'demo'); expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4)
  expect(screen.queryByText('Observed professor')).toBeNull()
  expect(readBrowserCourses(localStorage).snapshot.records).toHaveLength(1)
})
it('does not display fictional cards without an explicit source choice, even before a real import', async () => {
  mount(); expect(screen.queryByRole('heading', { name: fixtures[0].title })).toBeNull()
  await selectOption(userEvent.setup(), screen.getByRole('combobox', { name: 'Source' }), 'demo')
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4)
})
it('recovers genuine duplicate identities without dropping sections, deadlines, timestamps or professor metadata', async () => {
  const second = { ...record, professor: undefined, url: url + '&section=2', lastSyncedAt: '2026-10-15T12:00:00Z', sections: [{ id: 'id:2', title: 'Seminar', position: 1, activities: [{ title: 'Assignment', type: 'assignment', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=901', deadlineText: '30.10.2026 18:00' }] }] }
  const raw = JSON.stringify({ version: 1, records: [record, second], importedAt: '2026-10-15T12:00:00Z' })
  localStorage.setItem(BROWSER_COURSES_KEY, raw)
  const snapshot = readBrowserCourses(localStorage).snapshot
  expect(snapshot.records).toHaveLength(1); expect(snapshot.records[0].sections).toHaveLength(2)
  expect(snapshot.records[0].professor).toBe('Observed professor'); expect(snapshot.records[0].lastSyncedAt).toBe(second.lastSyncedAt)
  expect(snapshot.records[0].sections![1].activities[0].deadlineText).toBe('30.10.2026 18:00')
  expect(validateBrowserCourses([record, second])[0].sections).toHaveLength(2)
  expect(localStorage.getItem(BROWSER_COURSES_KEY)).toBe(raw)
  expect(courseKey(browserCatalog(snapshot)[0])).toBe(key); expect(courseSource(fixtures[0])).toBe('demo')
})
it('repeated synchronization keeps stable course/file associations and leaves local bytes intact', async () => {
  seed(); await storeDocuments([{ metadata, blob: new Blob(['test']) }]); seed(); seed()
  expect(readBrowserCourses(localStorage).snapshot.records).toHaveLength(1)
  expect(readBrowserCourses(localStorage).snapshot.records[0].sections![0].activities).toHaveLength(3)
  expect(await (await getDocumentBlob(metadata.id))!.text()).toBe('test')
})
it('portals the custom dropdown outside a clipping card and supports keyboard selection', async () => {
  function Example() { const [value, setValue] = useState('one'); return <div data-testid="clip" style={{ overflow: 'hidden' }}><Select aria-label="Choice" value={value} onValueChange={setValue}><option value="one">One</option><option value="two">Two</option></Select></div> }
  render(<Example />); const user = userEvent.setup(), trigger = screen.getByRole('combobox')
  trigger.focus(); await user.keyboard('{Enter}'); expect(screen.getByRole('listbox').closest('[data-testid="clip"]')).toBeNull()
  await user.keyboard('{ArrowDown}{Enter}'); expect(trigger.textContent).toBe('Two'); expect(document.activeElement).toBe(trigger)
})
it('keeps a dropdown within a native dialog top layer and Escape closes only the dropdown', async () => {
  const close = vi.fn(); render(<Modal title="Dialog" onClose={close}><Select aria-label="Choice" value="one" onValueChange={() => {}}><option value="one">One</option></Select></Modal>)
  const user = userEvent.setup(); screen.getByRole('combobox').focus(); await user.keyboard(' ')
  expect(screen.getByRole('listbox').closest('dialog')).toBe(screen.getByRole('dialog'))
  await user.keyboard('{Escape}'); expect(close).not.toHaveBeenCalled(); expect(screen.queryByRole('listbox')).toBeNull()
})
it.each(['ro', 'en'])('keeps time as HH:mm without date conversion in %s, with minute-level keyboard selection', async language => {
  await i18n.changeLanguage(language)
  function Example() { const [value, setValue] = useState('23:59'); return <><TimePicker value={value} onChange={setValue} /><output>{value}</output></> }
  render(<Example />); const user = userEvent.setup()
  await selectOption(user, screen.getByRole('combobox', { name: i18n.t('refinement.hours') }), '00')
  expect(screen.getByRole('status').textContent).toBe('00:59')
  await selectOption(user, screen.getByRole('combobox', { name: i18n.t('refinement.minutes') }), '07')
  expect(screen.getByRole('status').textContent).toBe('00:07')
})
it('renders readable schedule dates with machine-readable local time, long titles, completion and deletion', async () => {
  const task = { id: 'task', title: 'Long personal event '.repeat(10), course: 'Course', source: 'personal' as const, date: '2026-11-20', time: '23:59', done: false }
  const toggle = vi.fn(), remove = vi.fn(); render(<StudyPlanner courses={[]} tasks={[task]} addTask={() => {}} toggleTask={toggle} deleteTask={remove} />)
  expect(document.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-20T23:59')
  expect(document.querySelector('time')?.getAttribute('aria-label')).toContain('23:59')
  expect(screen.getByText('Course · ' + i18n.t('workspace.personal'))).toBeTruthy()
  const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: i18n.t('planner.finish') + ' ' + task.title.trim() }))
  expect(toggle).toHaveBeenCalledWith('task'); await user.click(screen.getByRole('button', { name: /Delete/ })); expect(remove).toHaveBeenCalledWith('task')
})
it('distinguishes file metadata, real folder children, unsupported links and missing cached bytes', () => {
  expect(resourceAvailability(activity, key, [metadata], [])).toBe('available')
  expect(resourceAvailability(activity, key, [metadata], [metadata.id])).toBe('downloaded')
  expect(resourceAvailability(child, key, [], [])).toBe('available')
  expect(resourceAvailability({ ...activity, type: 'assignment' }, key, [], [])).toBe('unsupported')
  expect(resourceAvailability({ ...activity, url: 'https://untrusted.example/file.pdf' }, key, [], [])).toBe('unsupported')
})
it.each([['Notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', false], ['Notes.txt', 'text/plain', true]])('offers preview only for supported cached %s bytes', async (name, mime, preview) => {
  seed(); await storeDocuments([{ metadata: { ...metadata, name, mime }, blob: new Blob(['test']) }]); mount('/courses/unitbv-visible-1735')
  const row = screen.getByText(activity.title).closest('li')!
  await within(row).findByText('Downloaded')
  expect(Boolean(within(row).queryByRole('button', { name: 'Preview: Actual notes' }))).toBe(preview)
})
it('missing local bytes show explicit download and never preview; folder children retain their download action', async () => {
  seed(); mount('/courses/unitbv-visible-1735')
  const row = screen.getByText(activity.title).closest('li')!
  await waitFor(() => expect(within(row).queryByRole('button', { name: /Preview:/ })).toBeNull())
  expect(within(row).getByRole('button', { name: 'Download: Actual notes' })).toBeTruthy()
  expect(within(screen.getByText(child.title).closest('li')!).getByRole('button', { name: 'Download: Folder PDF' })).toBeTruthy()
})
it('uses the existing single-item download pipeline after consent, never producing a ZIP or including other files', async () => {
  seed(); await storeDocuments([{ metadata, blob: new Blob(['test']) }]); const run = vi.spyOn(batch, 'runCourseBatch').mockResolvedValue({ stage: 'finished', completed: 1, total: 1, bytes: 4, downloaded: 1, reused: 0, failures: 0, title: activity.title, failed: [], documentIds: [metadata.id], cancelled: false })
  const zip = vi.spyOn(files, 'downloadBlob').mockImplementation(() => {})
  render(<MemoryRouter><CourseBatchDownload courseId="1735" resourceUrl={fileUrl} /></MemoryRouter>)
  const user = userEvent.setup(); expect(run).not.toHaveBeenCalled()
  await user.click(screen.getByRole('checkbox', { name: /I may download this document/ }))
  await user.click(screen.getByRole('button', { name: 'Download', exact: true }))
  await screen.findByText('The document is saved locally and available for download and ZIP.')
  expect(run.mock.calls[0][0].items.map(item => item.resourceUrl)).toEqual([fileUrl])
  expect(run.mock.calls[0][1].includeLocalUploads).toBe(false); expect(zip).not.toHaveBeenCalled()
})
it('reports access failure honestly and retries only after a new explicit click', async () => {
  seed(); const run = vi.spyOn(batch, 'runCourseBatch').mockRejectedValueOnce(new Error('documentRestricted')).mockRejectedValueOnce(new Error('documentNetwork'))
  render(<MemoryRouter><CourseBatchDownload courseId="1735" resourceUrl={childUrl} /></MemoryRouter>)
  const user = userEvent.setup(); await user.click(screen.getByRole('checkbox', { name: /I may download this document/ })); await user.click(screen.getByRole('button', { name: 'Download', exact: true }))
  expect((await screen.findByRole('alert')).textContent).toContain(i18n.t('batchDownload.errors.documentRestricted'))
  expect(screen.queryByText(i18n.t('unitbvDownload.saved'))).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Retry download', exact: true })); await waitFor(() => expect(run).toHaveBeenCalledTimes(2))
  expect(run.mock.calls[0][0].items.map(item => item.resourceUrl)).toEqual([childUrl])
  expect(await getDocumentBlob(metadata.id)).toBeUndefined()
})

it('does not report a saved file when a transfer report points to missing IndexedDB bytes', async () => {
  seed(); vi.spyOn(batch, 'runCourseBatch').mockResolvedValue({ stage: 'finished', completed: 1, total: 1, bytes: 4, downloaded: 1, reused: 0, failures: 0, title: activity.title, failed: [], documentIds: ['missing-file'], cancelled: false })
  render(<MemoryRouter><CourseBatchDownload courseId="1735" resourceUrl={fileUrl} /></MemoryRouter>)
  const user = userEvent.setup(); await user.click(screen.getByRole('checkbox', { name: /I may download this document/ })); await user.click(screen.getByRole('button', { name: 'Download', exact: true }))
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('documents.noAvailable'))
  expect(screen.queryByText(i18n.t('unitbvDownload.saved'))).toBeNull()
})
it('does not auto-promote ambiguous URL/source records to UNITBV or deduplicate them by name', () => {
  seed(); const real = browserCatalog(readBrowserCourses(localStorage).snapshot)[0]
  expect(courseSource({ ...real, moodleId: undefined })).toBe('unknown')
  expect(courseSource({ ...real, originalCourseUrl: { url: url + '&id=1735', verifiedAt: '2026-10-15' } })).toBe('unknown')
  expect(courseSource({ ...real, originalCourseUrl: { url: url.replace('1735', '1.735e3'), verifiedAt: '2026-10-15' } })).toBe('unknown')
  expect(courseSource({ ...fixtures[0], title: real.title })).toBe('demo')
  expect(courseSource({ ...real, sourcePlatform: { id: 'legacy', mode: 'authorized', name: 'UNITBV' } })).toBe('unknown')
})

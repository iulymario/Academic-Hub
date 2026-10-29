import { selectOption } from './selectHelper'
import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { IDBObjectStore } from 'fake-indexeddb'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { GUEST, setWorkspace, workspaceDatabase, workspaceStorage, workspaceEnvelopeKey } from '../src/data/workspace'
import { courseSource, plannerTaskSource } from '../src/data/provenance'
import { previewGuestImport, importGuestData } from '../src/data/guestImport'
import { BROWSER_COURSES_KEY, browserCatalog, importBrowserCourses, readBrowserCourses } from '../src/data/browserCourseImport'
import { listDocuments, storeDocuments, getDocumentBlob } from '../src/data/documentStorage'
import { assignmentIdentity, stageAssignmentFiles } from '../src/assignments/drafts'
import { saveAssignmentDraft, loadAssignmentDraft } from '../src/data/assignmentDraftStorage'
import { courseKey } from '../src/data/catalogPreferences'
import { PLANNER_KEY, readPlanner, courseDeadlines } from '../src/data/plannerStorage'
import { initialTasks, courses as fixtures } from '../src/data/mock'
import { createCourseZip } from '../src/documents/createZip'
import JSZip from 'jszip'
import { resourceDocument, resolveProviderDocument } from '../src/documents/providerResources'
import { emptySnapshot, ELEARNING_STORAGE_KEY } from '../src/data/elearningStorage'
import { AuthProvider } from '../src/auth/AuthContext'
import type { AuthService } from '../src/auth/service'
import { AppContent } from '../src/App'
import i18n, { i18nReady } from '../src/i18n'

const url = 'https://elearning.unitbv.ro/course/view.php?id=239'
const assignUrl = 'https://elearning.unitbv.ro/mod/assign/view.php?id=83'
const record = { title: 'Actual captured subject', professor: 'Observed teacher', url, source: 'unitbv-visible-dom', sections: [{ id: 'id:44', title: 'General', position: 0, activities: [
  { title: 'Document', type: 'file', url: 'https://elearning.unitbv.ro/mod/resource/view.php?id=82' },
  { title: 'Assignment', type: 'assignment', url: assignUrl, moodleId: 83, deadlineText: '2026-11-12T14:00:00+02:00' },
  { title: 'Group milestones', type: 'page', url: 'https://elearning.unitbv.ro/mod/page/view.php?id=84' },
] }] }
const key = 'unitbv-browser:unitbv-visible-239'
const identity = assignmentIdentity(url, { type: 'assignment', url: assignUrl })
const personal = { id: 'personal-one', title: 'My personal study', course: '', date: '2026-11-10', time: '09:00', done: false, source: 'personal' as const }
const legacy = { id: 'legacy-one', title: 'Unclassified legacy event', course: '', date: '2026-11-10', time: '10:00', done: false }
beforeEach(async () => { localStorage.clear(); setWorkspace(GUEST); vi.stubGlobal('crypto', webcrypto); await i18nReady; await i18n.changeLanguage('en'); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); setWorkspace(GUEST) })
async function seed() {
  importBrowserCourses([record], workspaceStorage(GUEST), { allowNewSynchronized: true })
  await storeDocuments([{ metadata: { id: 'stable-file', courseKey: key, name: 'Lecture.txt', size: 8, mime: 'text/plain', origin: 'upload', section: 'general', createdAt: '2026-10-15' }, blob: new Blob(['original']) }], GUEST)
  await saveAssignmentDraft(identity, await stageAssignmentFiles([], [new File(['draft bytes'], 'assignment.txt', { type: 'text/plain' })]), 0, GUEST)
  workspaceStorage(GUEST).setItem('academic-hub-catalog-v1', JSON.stringify({ version: 1, favorites: [key], sort: 'desc' }))
  workspaceStorage(GUEST).setItem(PLANNER_KEY, JSON.stringify({ version: 1, tasks: [...initialTasks, personal, legacy], deadlines: [] }))
  return previewGuestImport()
}
it('distinguishes verified UNITBV metadata, explicit fixtures and unknown lookalikes without title inference', async () => {
  const preview = await seed(), actual = preview.courses.find(c => courseKey(c) === key)!
  expect(courseSource(actual)).toBe('unitbv'); expect(courseSource(fixtures[0])).toBe('demo')
  expect(courseSource({ ...fixtures[0], title: actual.title, sourcePlatform: { id: 'legacy', mode: 'authorized', name: 'UNITBV' } })).toBe('unknown')
  expect(courseSource({ ...actual, originalCourseUrl: { url: 'https://untrusted.example/course/view.php?id=239', verifiedAt: '' } })).toBe('unknown')
  expect(courseSource({ ...actual, moodleId: 240 })).toBe('unknown')
  expect(courseSource({ ...actual, originalCourseUrl: undefined })).toBe('unknown')
  expect(plannerTaskSource({ ...personal, source: 'unitbv' }, [actual])).toBe('unknown')
  expect(plannerTaskSource({ ...personal, source: 'unitbv', courseKey: key, activityId: assignUrl, deadlineText: record.sections[0].activities[1].deadlineText }, [actual])).toBe('unitbv')
})
it('copies real courses, sections, blobs, drafts, favorites and exact deadlines without modifying guest originals', async () => {
  const preview = await seed(), original = { ...localStorage }
  const result = await importGuestData('account-a', preview, [key], true, () => {})
  expect(result.committed).toBe(true); expect(result.failed).toEqual([])
  for (const [k, v] of Object.entries(original)) expect(localStorage.getItem(k)).toBe(v)
  const catalog = readBrowserCourses(workspaceStorage('account-a')).snapshot
  expect(catalog.records[0].sections).toEqual(preview.browser.records[0].sections)
  expect(await (await getDocumentBlob('stable-file', 'account-a'))!.text()).toBe('original')
  expect(await (await loadAssignmentDraft(identity, 'account-a'))!.files[0].blob.text()).toBe('draft bytes')
  expect(JSON.parse(workspaceStorage('account-a').getItem('academic-hub-catalog-v1')!).favorites).toEqual([key])
  const planner = readPlanner('account-a')
  expect(planner.tasks.map(v => v.id)).toEqual(['personal-one', 'legacy-one'])
  expect(planner.tasks[1].source).toBe('unknown')
  expect(planner.deadlines).toHaveLength(1); expect(planner.deadlines[0]).toMatchObject({ courseKey: key, activityId: assignUrl, deadlineText: '2026-11-12T14:00:00+02:00', source: 'unitbv', moodleCourseId: 239 })
  expect(courseDeadlines(browserCatalog(catalog))).toHaveLength(1) // Moodle Page milestones are never assignment deadlines.
  expect(await listDocuments(GUEST)).toHaveLength(1)
})
it('isolates Guest, account A and account B even when stable document/course IDs match', async () => {
  const preview = await seed(); await importGuestData('account-a', preview, [key], false, () => {})
  expect(readBrowserCourses(workspaceStorage('account-b')).snapshot.records).toEqual([])
  expect(await listDocuments('account-b')).toEqual([]); expect(await loadAssignmentDraft(identity, 'account-b')).toBeUndefined()
  await storeDocuments([{ metadata: preview.documents[0], blob: new Blob(['changed!']) }], 'account-a')
  expect(await (await getDocumentBlob('stable-file', GUEST))!.text()).toBe('original')
  expect(await (await getDocumentBlob('stable-file', 'account-a'))!.text()).toBe('changed!')
  const bound = workspaceStorage('account-a'); setWorkspace('account-b'); bound.setItem('preference', 'only A')
  expect(workspaceStorage('account-b').getItem('preference')).toBeNull()
})
it('reuses files/drafts and stable metadata IDs on repeated and concurrent imports', async () => {
  const preview = await seed()
  const results = await Promise.all([importGuestData('account-a', preview, [key], true, () => {}), importGuestData('account-a', preview, [key], true, () => {})])
  expect(results.every(v => v.committed)).toBe(true); expect(results[1].reused).toBe(2)
  expect(await listDocuments('account-a')).toHaveLength(1)
  expect(readBrowserCourses(workspaceStorage('account-a')).snapshot.records).toHaveLength(1)
  expect(readPlanner('account-a').tasks).toHaveLength(2); expect(readPlanner('account-a').deadlines).toHaveLength(1)
})
it('copies demo courses/events only when selected separately', async () => {
  const preview = await seed()
  await importGuestData('account-a', preview, [key], false, () => {})
  expect(readPlanner('account-a').tasks.some(v => v.source === 'demo')).toBe(false)
  await importGuestData('account-a', preview, [courseKey(fixtures[0])], false, () => {})
  expect(readPlanner('account-a').tasks.map(v => v.id)).toEqual(['1'])
  expect(readPlanner('account-a').tasks[0].source).toBe('demo')
})
it('keeps existing account metadata, draft bytes and personal entries while adding missing guest activities', async () => {
  const preview = await seed()
  importBrowserCourses([{ ...record, professor: 'Account teacher', sections: [{ id: 'id:44', title: 'Account section title', position: 0, activities: [record.sections[0].activities[0]] }] }], workspaceStorage('account-a'), { allowNewSynchronized: true })
  await saveAssignmentDraft(identity, await stageAssignmentFiles([], [new File(['account draft'], 'account.txt', { type: 'text/plain' })]), 0, 'account-a')
  const result = await importGuestData('account-a', preview, [key], true, () => {})
  expect(result.committed).toBe(true)
  const actual = readBrowserCourses(workspaceStorage('account-a')).snapshot.records[0]
  expect(actual.professor).toBe('Account teacher'); expect(actual.sections![0].title).toBe('Account section title'); expect(actual.sections![0].activities).toHaveLength(3)
  expect(await (await loadAssignmentDraft(identity, 'account-a'))!.files[0].blob.text()).toBe('account draft')
})
it('retains completed assets after metadata quota failure and safely resumes without duplicating them', async () => {
  const preview = await seed(), realSet = Storage.prototype.setItem
  const failure = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (k === workspaceEnvelopeKey('account-a') && v.includes(BROWSER_COURSES_KEY)) throw new DOMException('Quota', 'QuotaExceededError')
    realSet.call(this, k, v)
  })
  const result = await importGuestData('account-a', preview, [key], false, () => {})
  expect(result.committed).toBe(false); expect(result.failed).toContain('workspace.publishFailed')
  expect(readBrowserCourses(workspaceStorage('account-a')).snapshot.records).toHaveLength(0)
  expect(await listDocuments('account-a')).toHaveLength(1)
  failure.mockRestore()
  const retry = await importGuestData('account-a', await previewGuestImport(), [key], false, () => {})
  expect(retry.committed).toBe(true); expect(retry.reused).toBe(2)
})
it('reports binary quota failures without publishing course metadata or damaging guest bytes', async () => {
  const preview = await seed(), realPut = IDBObjectStore.prototype.put
  const failure = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (this.transaction.db.name.includes(':account:account-a') && this.name === 'bytes') throw new DOMException('Quota', 'QuotaExceededError')
    return realPut.apply(this, args)
  })
  const result = await importGuestData('account-a', preview, [key], false, () => {})
  expect(result.committed).toBe(false); expect(result.failed).toContain('Lecture.txt')
  expect(await listDocuments('account-a')).toHaveLength(0)
  expect(await (await getDocumentBlob('stable-file', GUEST))!.text()).toBe('original')
  failure.mockRestore(); expect((await importGuestData('account-a', preview, [key], false, () => {})).committed).toBe(true)
})
it('handles cancellation and an account switch during copying without writing to the new account', async () => {
  const preview = await seed(); let cancel = false
  const result = await importGuestData('account-a', preview, [key], false, p => { if (p.copied) { cancel = true; setWorkspace('account-b') } }, () => cancel)
  expect(result.committed).toBe(false); expect(result.failed).toContain('workspace.cancelled')
  expect(await listDocuments('account-b')).toEqual([]); expect(await listDocuments('account-a')).toHaveLength(1)
  expect(readBrowserCourses(workspaceStorage('account-a')).snapshot.records).toHaveLength(0)
  expect((await importGuestData('account-a', preview, [key], false, () => {})).committed).toBe(true)
})
it('fails closed for corrupt account envelopes and missing guest binaries; preserves originals for recovery', async () => {
  const preview = await seed()
  localStorage.setItem(workspaceEnvelopeKey('account-a'), '{bad')
  await expect(importGuestData('account-a', preview, [key], false, () => {})).rejects.toThrow()
  expect(localStorage.getItem(workspaceEnvelopeKey('account-a'))).toBe('{bad')
  const missing = { ...preview, documents: [{ ...preview.documents[0], id: 'missing' }] }
  const result = await importGuestData('account-b', missing, [key], false, () => {})
  expect(result.failed).toContain('workspace.missingFile'); expect(result.committed).toBe(false)
  await expect(importGuestData(GUEST, preview, [key], false, () => {})).rejects.toThrow()
})
it('preserves conflicting account files instead of silently replacing them', async () => {
  const preview = await seed(); await storeDocuments([{ metadata: { ...preview.documents[0], name: 'My updated file.txt' }, blob: new Blob(['updated!']) }], 'account-a')
  const result = await importGuestData('account-a', preview, [key], false, () => {})
  expect(result.failed).toContain('workspace.conflict'); expect(result.committed).toBe(false)
  expect(await (await getDocumentBlob('stable-file', 'account-a'))!.text()).toBe('updated!')
})
function serviceFor(id: string) {
  let listener: (event: string, value: Session | null) => void = () => {}
  const session = { user: { id, email: `${id}@example.com`, user_metadata: { full_name: id }, app_metadata: {}, aud: 'authenticated', created_at: '' }, access_token: 'synthetic', refresh_token: 'synthetic', expires_in: 3600, token_type: 'bearer' } as Session
  return { getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }), subscribe: (fn: typeof listener) => { listener = fn; return { unsubscribe: vi.fn() } }, logout: vi.fn(async () => { listener('SIGNED_OUT', null); return { error: null } }) } as unknown as AuthService
}
it('requires preview and confirmation, selects only UNITBV by default, and updates My Courses immediately', async () => {
  await seed(); const ui = userEvent.setup(), service = serviceFor('account-a')
  render(<MemoryRouter initialEntries={['/settings']}><AuthProvider service={service}><AppContent /></AuthProvider></MemoryRouter>)
  await screen.findByRole('button', { name: 'Review guest data' })
  expect(readBrowserCourses(workspaceStorage('account-a')).snapshot.records).toHaveLength(0)
  await ui.click(screen.getByRole('button', { name: 'Review guest data' }))
  const checkbox = await screen.findByRole('checkbox', { name: /Actual captured subject/ }) as HTMLInputElement
  expect(checkbox.checked).toBe(true)
  expect((screen.getByRole('checkbox', { name: /Baze de date/ }) as HTMLInputElement).checked).toBe(false)
  expect((screen.getByRole('button', { name: 'Copy selected data' }) as HTMLButtonElement).disabled).toBe(true)
  await ui.click(screen.getByRole('checkbox', { name: /I confirm copying/ }))
  await ui.click(screen.getByRole('button', { name: 'Copy selected data' }))
  await screen.findByText(/Copy completed/)
  await ui.click(screen.getByRole('link', { name: 'My courses', exact: true }))
  expect(screen.getByRole('heading', { name: 'Actual captured subject' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Baze de date' })).toBeNull()
})
it('retains imported data through logout/re-login but not in a different account', async () => {
  const preview = await seed(); await importGuestData('account-a', preview, [key], false, () => {})
  const first = render(<MemoryRouter initialEntries={['/courses']}><AuthProvider service={serviceFor('account-a')}><AppContent /></AuthProvider></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Actual captured subject' }); const ui = userEvent.setup()
  await ui.click(screen.getByRole('link', { name: 'Settings', exact: true }))
  await ui.click(screen.getAllByRole('button', { name: 'Log out of this browser' })[0])
  expect(await screen.findByRole('heading', { name: 'Welcome to your study workspace.' })).toBeTruthy(); first.unmount()
  const second = render(<MemoryRouter initialEntries={['/courses']}><AuthProvider service={serviceFor('account-b')}><AppContent /></AuthProvider></MemoryRouter>)
  await screen.findByRole('heading', { name: 'My courses' })
  expect(screen.queryByRole('heading', { name: 'Actual captured subject' })).toBeNull(); second.unmount()
  render(<MemoryRouter initialEntries={['/courses']}><AuthProvider service={serviceFor('account-a')}><AppContent /></AuthProvider></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: 'Actual captured subject' })).toBeTruthy()
})

it('uses copied account bytes in the existing ZIP pipeline and excludes assignment draft files', async () => {
  const preview = await seed(); await importGuestData('account-a', preview, [key], false, () => {})
  const courses = browserCatalog(readBrowserCourses(workspaceStorage('account-a')).snapshot)
  const result = await createCourseZip(courses, await listDocuments('account-a'), id => getDocumentBlob(id, 'account-a'), () => {})
  const zip = await JSZip.loadAsync(result.bytes!)
  const name = Object.keys(zip.files).find(name => name.endsWith('/Lecture.txt'))!
  expect(await zip.file(name)!.async('string')).toBe('original')
  expect(Object.keys(zip.files).some(name => name.includes('assignment.txt'))).toBe(false)
})
it('filters All/UNITBV/Demo/Unknown and excludes demo deadlines and fictional metrics from Dashboard', async () => {
  await seed()
  workspaceStorage(GUEST).setItem(ELEARNING_STORAGE_KEY, JSON.stringify({ ...emptySnapshot(), courses: [{ ...fixtures[0], id: 'legacy', title: 'Legacy subject', sourcePlatform: { id: 'legacy', mode: 'authorized', name: 'Legacy' } }] }))
  const view = render(<MemoryRouter initialEntries={['/courses']}><AuthProvider service={null}><AppContent /></AuthProvider></MemoryRouter>), ui = userEvent.setup()
  const source = screen.getByRole('combobox', { name: i18n.t('catalog.source') })
  await selectOption(ui, source, 'unitbv'); expect(screen.getByRole('heading', { name: 'Actual captured subject' })).toBeTruthy(); expect(screen.queryByRole('heading', { name: 'Baze de date' })).toBeNull()
  await selectOption(ui, source, 'demo'); expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4)
  await selectOption(ui, source, 'unknown'); expect(screen.getByRole('heading', { name: 'Legacy subject' })).toBeTruthy()
  await ui.click(screen.getByRole('link', { name: 'Dashboard', exact: true }))
  expect(screen.getByText(i18n.t('workspace.realSummary', { count: 1, deadlines: 1 }))).toBeTruthy()
  expect(screen.queryByText(initialTasks[0].title)).toBeNull(); expect(screen.queryByText('24 hours')).toBeNull(); expect(screen.queryByText('7 days')).toBeNull()
  view.unmount()
})
it('persists newly created personal planner entries across refresh while keeping demo fixtures hidden by default', async () => {
  const ui = userEvent.setup()
  let view = render(<MemoryRouter initialEntries={['/study-planner']}><AuthProvider service={null}><AppContent /></AuthProvider></MemoryRouter>)
  expect(screen.queryByText(initialTasks[0].title)).toBeNull()
  await ui.click(screen.getByRole('button', { name: i18n.t('planner.add') }))
  await ui.type(screen.getByLabelText(i18n.t('planner.sessionTitle')), 'Personal revision')
  await ui.click(screen.getByRole('button', { name: i18n.t('planner.save') }))
  expect(screen.getByRole('heading', { name: 'Personal revision' })).toBeTruthy()
  view.unmount(); view = render(<MemoryRouter initialEntries={['/study-planner']}><AuthProvider service={null}><AppContent /></AuthProvider></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'Personal revision' })).toBeTruthy()
  expect(readPlanner(GUEST).tasks.find(v => v.title === 'Personal revision')?.source).toBe('personal')
  await ui.click(screen.getByRole('checkbox', { name: 'Show demo planner entries' }))
  expect(screen.getByText(initialTasks[0].title)).toBeTruthy()
})
it('keeps an asynchronous provider cache write in the initiating account after an account switch', async () => {
  setWorkspace('account-a'); let finish!: (blob: Blob) => void
  const download = vi.fn(() => new Promise<Blob>(resolve => { finish = resolve }))
  const resource = { id: 'resource-one', providerId: 'provider', courseId: 'course', courseKey: key, name: 'text.txt', section: 'general' as const, mime: 'text/plain', size: 8, updatedAt: '2026-10-15T00:00:00Z', downloadable: true }
  const provider = { id: 'provider', mode: 'authorized' as const, listCourses: async () => [], listCourseResources: async () => [resource], downloadResource: download }
  const running = resolveProviderDocument(resourceDocument(resource, provider.mode), [resource], provider)
  await waitFor(() => expect(download).toHaveBeenCalledOnce()); setWorkspace('account-b'); finish(new Blob(['original']))
  await running
  expect(await listDocuments('account-a')).toHaveLength(1); expect(await listDocuments('account-b')).toHaveLength(0)
})

it('rejects stale or damaged guest bytes when a stored digest is available', async () => {
  const preview = await seed()
  const stale = { ...preview, documents: [{ ...preview.documents[0], sha256: '0'.repeat(64) }] }
  const result = await importGuestData('account-a', stale, [key], false, () => {})
  expect(result.committed).toBe(false); expect(result.failed).toContain('workspace.changedFile')
  expect(await listDocuments('account-a')).toHaveLength(0)
  expect(await (await getDocumentBlob('stable-file', GUEST))!.text()).toBe('original')
})

it('reports corrupt existing account drafts rather than replacing them or claiming copy success', async () => {
  const preview = await seed()
  await saveAssignmentDraft(identity, await stageAssignmentFiles([], [new File(['account'], 'account.txt', { type: 'text/plain' })]), 0, 'account-a')
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(workspaceDatabase('academic-hub-assignment-drafts', 'account-a'), 1)
    request.onsuccess = () => { const db = request.result, tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put({ id: identity.id, version: 99 }); tx.oncomplete = () => { db.close(); resolve() }; tx.onerror = () => reject(tx.error) }
    request.onerror = () => reject(request.error)
  })
  const result = await importGuestData('account-a', preview, [key], false, () => {})
  expect(result.committed).toBe(false); expect(result.failed).toContain('assignment:83')
  expect(readBrowserCourses(workspaceStorage('account-a')).snapshot.records).toHaveLength(0)
  expect(await (await loadAssignmentDraft(identity, GUEST))!.files[0].blob.text()).toBe('draft bytes')
})

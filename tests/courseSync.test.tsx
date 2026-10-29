// @vitest-environment-options {"url":"http://localhost:5173"}
import './documentSetup'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import i18n, { i18nReady } from '../src/i18n'
import { BROWSER_COURSES_KEY, browserCatalog, importBrowserCourses, readBrowserCourses, validateBrowserCourses } from '../src/data/browserCourseImport'
import { normalizeCourses } from '../extension/protocol.js'
import { storeDocuments, listDocuments, getDocumentBlob } from '../src/data/documentStorage'
import { createCourseZip } from '../src/documents/createZip'
import JSZip from 'jszip'
import { requestExtensionCourses } from '../src/providers/extensionBridge'

// Representative Moodle 4.x sections/cm wrappers with synthetic IDs, not a UNITBV capture.
const base = { title: 'Etica în afaceri', url: 'https://elearning.unitbv.ro/course/view.php?id=321', source: 'unitbv-visible-dom' }
const moduleUrl = (module: string, id: number) => `https://elearning.unitbv.ro/mod/${module}/view.php?id=${id}`
const activity = (module: string, id: number, title: string, extra = '') => `<li class="activity modtype_${module}" data-for="cmitem" id="module-${id}">
  <div data-region="activity-card"><a href="${moduleUrl(module, id)}"><img src="icon" alt="icon"></a>
  <div class="activityname"><a href="${moduleUrl(module, id)}&discard=extra"><span class="instancename">${title}<span class="accesshide">Hidden type label</span></span></a></div>${extra}
  <div class="activity-completion">Grade 9/10 Student private completion</div></div></li>`
const fixture = `<header id="page-header"><h1>Etica în afaceri</h1></header><main id="region-main"><ul>
  <li class="section course-section" data-for="section" data-id="44" data-number="0"><h3 class="sectionname">General</h3><ul>
    ${activity('forum', 11, 'Anunțuri')}${activity('resource', 12, 'Introducere.pdf')}
  </ul></li><li class="section" id="section-1" data-id="45"><h3 class="sectionname">Informații generale</h3><ul>
    ${activity('assign', 13, 'Temă etică', '<div data-region="activity-dates"><div>Opened: yesterday</div><div>Due: 20 October 2026</div></div>')}
    ${activity('folder', 14, 'Materiale')}${activity('url', 15, 'Bibliografie')}${activity('quiz', 16, 'Test')}${activity('forum', 17, 'Discuții')}
    ${activity('resource', 18, 'Cod de etică', '<span class="activitybadge">PDF</span>')}
  </ul></li></ul><div class="participants">Do not read student names</div><input type="password" value="never read"></main>`
beforeEach(async () => { localStorage.clear(); await i18nReady; await i18n.changeLanguage('ro'); window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); document.body.replaceChildren() })
async function extract(html = fixture, pathname = '/course/view.php', query = '?id=321') {
  document.body.innerHTML = html
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  vi.useFakeTimers()
  try {
    const script = readFileSync('extension/course-page.js', 'utf8')
    const pending = new Function('location', `return (\n${script}\n)`)({ origin: 'https://elearning.unitbv.ro', pathname, href: `https://elearning.unitbv.ro${pathname}${query}` })
    await vi.advanceTimersByTimeAsync(3200)
    expect(vi.getTimerCount()).toBe(0)
    return await pending
  } finally { vi.useRealTimers(); document.body.replaceChildren() }
}
it('extracts visible sections, supported types and explicit dates without grades, credentials or assumed professors', async () => {
  const result = await extract()
  const course = result.courses[0]
  expect(course.professor).toBeUndefined()
  expect(course.sections.map((section: any) => section.title)).toEqual(['General', 'Informații generale'])
  const activities = course.sections.flatMap((section: any) => section.activities)
  expect(activities.map((item: any) => item.type)).toEqual(['announcement', 'file', 'assignment', 'folder', 'link', 'quiz', 'forum', 'file'])
  expect(activities[1]).toMatchObject({ title: 'Introducere.pdf', extension: 'pdf', url: moduleUrl('resource', 12) })
  expect(activities[2].deadlineText).toBe('Due: 20 October 2026')
  const localized = (await extract(fixture.replace('Due: 20 October 2026', 'Dată limită: 20 octombrie 2026'))).courses[0]
  expect(localized.sections[1].activities[0].deadlineText).toBe('Dată limită: 20 octombrie 2026')
  expect(activities[7].extension).toBe('pdf')
  expect(JSON.stringify(course)).not.toMatch(/Grade|private completion|student names|never read|Hidden type|discard/)
  expect(normalizeCourses([course])).toEqual(validateBrowserCourses([course]))
})

it('accepts the reported genuine course URL id=239 through extraction and both runtime validators', async () => {
  const result = await extract(fixture, '/course/view.php', '?id=239')
  expect(result.courses[0].url).toBe('https://elearning.unitbv.ro/course/view.php?id=239')
  expect(normalizeCourses(result.courses)).toEqual(validateBrowserCourses(result.courses))
})

it('previews a valid course identity even when no visible sections or activities can be extracted', async () => {
  const result = await extract('<header id="page-header"><h1>Etica în afaceri</h1></header>', '/course/view.php', '?id=239')
  expect(result.courses).toEqual([{ title: 'Etica în afaceri', url: 'https://elearning.unitbv.ro/course/view.php?id=239', source: 'unitbv-visible-dom', sections: [] }])
  expect(result.warning).toBe('emptyCourse')
})

it.each(['', '?id=', '?id=abc', '?id=-239', '?id=239&id=240'])('rejects a missing/malformed course ID (%s) with safe diagnostics', async query => {
  const result = await extract(fixture, '/course/view.php', query)
  expect(result).toMatchObject({ error: 'missingCourseId', diagnostics: { pathname: '/course/view.php', courseId: null, reason: 'missing_course_id' } })
})

it('reports missing visible headings separately from extraction exceptions and never uses the browser title', async () => {
  document.title = 'Etica în afaceri'
  expect(await extract('<h1 hidden>Hidden heading</h1>', '/course/view.php', '?id=239')).toMatchObject({ error: 'missingCourseTitle', diagnostics: { headingExists: false, courseId: '239' } })
  vi.spyOn(Document.prototype, 'querySelectorAll').mockImplementation(() => { throw new Error('Private exception text') })
  expect(await extract(fixture, '/course/view.php', '?id=239')).toMatchObject({ error: 'extractionFailure', reason: 'extraction_exception' })
})

it('runtime validators share the same reasons and field paths for malformed metadata', async () => {
  const record = (await extract(fixture, '/course/view.php', '?id=239')).courses[0]
  for (const validator of [normalizeCourses, validateBrowserCourses]) {
    const bad = structuredClone(record); bad.sections[0].position = '0'
    try { validator([bad]); throw new Error('should reject') } catch (error) {
      expect(error).toMatchObject({ reason: 'section_order', field: 'courses.sections[0].position' })
    }
    const extension = structuredClone(record); extension.sections[0].activities[1].extension = '.pdf'
    try { validator([extension]); throw new Error('should reject') } catch (error) {
      expect(error).toMatchObject({ reason: 'activity_extension', field: 'courses.sections[0].activities[1].extension' })
    }
  }
})

it('website review accepts the empty-activity id=239 response and shows a warning before consent', async () => {
  const empty = (await extract('<header id="page-header"><h1>Etica în afaceri</h1></header>', '/course/view.php', '?id=239')).courses
  importBrowserCourses([{ ...base, url: empty[0].url }], localStorage)
  const extension = 'a'.repeat(32), code = '12345678-1234-1234-1234-123456789abc'
  window.history.replaceState(null, '', `/extension-import#extension=${extension}&transfer=${code}`)
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_id: string, _message: unknown, callback: (response: unknown) => void) => callback({ ok: true, courses: empty }) } })
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/extension-import']}><App /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Verifică lista din extensie' }))
  expect(screen.getByText(/Materia are un ID și un titlu valide/)).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Confirmă importul' }) as HTMLButtonElement).disabled).toBe(true)
})

it('website distinguishes an invalid response schema from a refused/expired secure transfer', async () => {
  const transfer = { extension: 'a'.repeat(32), code: '12345678-1234-1234-1234-123456789abc' }
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_id: string, _message: unknown, callback: (response: unknown) => void) => callback({ ok: true }) } })
  await expect(requestExtensionCourses(transfer, 'review')).rejects.toMatchObject({ key: 'extensionImport.invalidResponse', reason: 'course_list' })
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_id: string, _message: unknown, callback: (response: unknown) => void) => callback({ ok: false, error: 'expired' }) } })
  await expect(requestExtensionCourses(transfer, 'review')).rejects.toMatchObject({ key: 'extensionImport.transferError' })
})
it('rejects non-course pages and ignores hidden, external, participant and grade links', async () => {
  expect(await extract(fixture, '/my/courses.php')).toMatchObject({ error: 'unsupportedPage' })
  expect(await extract('<header id="page-header"><h1>Course</h1></header>')).toMatchObject({ warning: 'emptyCourse' })
  const html = fixture.replace(activity('resource', 12, 'Introducere.pdf'), `<li class="activity"><a href="https://evil.example/mod/resource/view.php?id=12">Foreign</a></li>
    <li class="activity" hidden><a href="${moduleUrl('resource', 19)}">Hidden.pdf</a></li>
    <li class="activity"><a href="https://elearning.unitbv.ro/grade/report/user/index.php?id=321">Grades</a></li>`)
  const data = (await extract(html)).courses[0]
  expect(JSON.stringify(data)).not.toMatch(/Foreign|Hidden.pdf|Grades|report\/user/)
})
it('requires a previously imported genuine course, merges idempotently, preserves stored details on listing reimport and moves activities without duplication', async () => {
  const incoming = (await extract()).courses
  expect(() => importBrowserCourses(incoming, localStorage)).toThrow('courseSync.importFirst')
  expect(localStorage.getItem(BROWSER_COURSES_KEY)).toBe(null)
  importBrowserCourses([{ ...base, professor: 'Alexandra ZAMFIR' }], localStorage)
  expect(importBrowserCourses(incoming, localStorage)).toMatchObject({ added: 0, updated: 1 })
  expect(importBrowserCourses(incoming, localStorage)).toMatchObject({ added: 0, updated: 0, unchanged: 1 })
  importBrowserCourses([base], localStorage)
  const saved = readBrowserCourses(localStorage).snapshot
  expect(saved.records[0].professor).toBe('Alexandra ZAMFIR')
  expect(saved.records[0].sections).toHaveLength(2)
  const moved = { ...incoming[0], sections: [{ ...incoming[0].sections[1], activities: [incoming[0].sections[0].activities[1]] }] }
  importBrowserCourses([moved], localStorage)
  const after = readBrowserCourses(localStorage).snapshot.records[0]
  expect(after.sections!.flatMap(section => section.activities).filter(item => item.url === moduleUrl('resource', 12))).toHaveLength(1)
  expect(after.sections![0].activities.some(item => item.type === 'announcement')).toBe(true)
  expect(after.lastSyncedAt).toBeTruthy()
})
it('both validators reject unsafe or mismatched resource links and strip unrelated payloads', async () => {
  const course = (await extract()).courses[0]
  for (const validator of [normalizeCourses, validateBrowserCourses]) {
    for (const url of ['https://evil.example/mod/resource/view.php?id=12', 'https://elearning.unitbv.ro/user/index.php?id=12', 'javascript:alert(1)']) {
      const bad = structuredClone(course); bad.sections[0].activities[0].url = url
      expect(() => validator([bad])).toThrow()
    }
    const mismatch = structuredClone(course); mismatch.sections[0].activities[0].type = 'file'
    expect(() => validator([mismatch])).toThrow()
    const excess = structuredClone(course); excess.sections[0].activities[0].grade = 'private'
    expect(JSON.stringify(validator([excess]))).not.toContain('private')
  }
})
it('renders metadata in both languages while preserving uploaded bytes, favorites, and per-course ZIP behavior', async () => {
  const metadata = (await extract()).courses
  importBrowserCourses([base], localStorage)
  const course = browserCatalog(readBrowserCourses(localStorage).snapshot)[0]
  const key = `${course.sourcePlatform.id}:${course.id}`
  const bytes = new Blob(['my own document'], { type: 'text/plain' })
  await storeDocuments([{ metadata: { id: 'owned', courseKey: key, section: 'general', name: 'local.txt', mime: 'text/plain', size: bytes.size, origin: 'upload', createdAt: new Date().toISOString() }, blob: bytes }])
  localStorage.setItem('academic-hub-catalog-v1', JSON.stringify({ version: 1, favorites: [key], sort: 'asc' }))
  importBrowserCourses(metadata, localStorage)
  expect((await listDocuments()).find(item => item.id === 'owned')).toBeTruthy()
  const zip = await createCourseZip(browserCatalog(readBrowserCourses(localStorage).snapshot), await listDocuments(), getDocumentBlob, () => {})
  expect(zip.included).toBe(1)
  const archive = await JSZip.loadAsync(zip.bytes!)
  expect(Object.keys(archive.files).filter(name => !archive.files[name].dir)).toEqual(['Etica în afaceri/General/local.txt'])
  expect(localStorage.getItem('academic-hub-catalog-v1')).toContain(key)
  let view = render(<MemoryRouter initialEntries={['/courses/unitbv-visible-321']}><App /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'Informații generale' })).toBeTruthy()
  expect(screen.getByText('Introducere.pdf')).toBeTruthy()
  expect(screen.getAllByText('Doar metadate · fișierul nu este stocat local').length).toBeGreaterThan(0)
  expect(await screen.findByText('local.txt')).toBeTruthy()
  view.unmount()
  await i18n.changeLanguage('en')
  view = render(<MemoryRouter initialEntries={['/courses/unitbv-visible-321']}><App /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'UNITBV sections and activities' })).toBeTruthy()
  expect(screen.getByText('Introducere.pdf')).toBeTruthy()
  expect(screen.getAllByText('Metadata only · file not stored locally').length).toBeGreaterThan(0)
  view.unmount()
})

it('retains recoverable course metadata when stored sections are corrupt and exposes storage failures', async () => {
  const incoming = (await extract()).courses
  localStorage.setItem(BROWSER_COURSES_KEY, JSON.stringify({ version: 1, records: [{ ...base, sections: [{ invalid: true }] }], importedAt: null }))
  expect(readBrowserCourses(localStorage)).toMatchObject({ warning: true, snapshot: { records: [base] } })
  importBrowserCourses(incoming, localStorage)
  expect(localStorage.getItem(`${BROWSER_COURSES_KEY}-recovery`)).toContain('invalid')
  const old = localStorage.getItem(BROWSER_COURSES_KEY)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage full') })
  expect(() => importBrowserCourses(incoming, localStorage)).toThrow('extensionImport.storageError')
  expect(localStorage.getItem(BROWSER_COURSES_KEY)).toBe(old)
})
it('previews course contents on the website and still requires explicit confirmation before saving', async () => {
  const metadata = (await extract()).courses
  importBrowserCourses([base], localStorage)
  const extension = 'a'.repeat(32), code = '12345678-1234-1234-1234-123456789abc'
  window.history.replaceState(null, '', `/extension-import#extension=${extension}&transfer=${code}`)
  const sendMessage = vi.fn((_id, message, callback) => callback(message.type === 'result' ? { ok: true } : { ok: true, courses: metadata }))
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/extension-import']}><App /></MemoryRouter>)
  expect(sendMessage).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Verifică lista din extensie' }))
  expect(screen.getByRole('heading', { name: 'General' })).toBeTruthy()
  expect(readBrowserCourses(localStorage).snapshot.records[0].sections).toBeUndefined()
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Confirmă importul' }))
  expect(await screen.findByText(/Import reușit: 0 cursuri noi, 1 actualizate/)).toBeTruthy()
  expect(readBrowserCourses(localStorage).snapshot.records[0].sections).toHaveLength(2)
})

it('cleans only section control nodes, retaining legitimate RO/EN titles and activity names', async () => {
  const html = fixture.replace('<h3 class="sectionname">General</h3>', '<h3 class="sectionname"><a role="button" href="#section-0">General</a> <a role="button" data-action="collapseall">Collapse all</a><span class="section-actions"><a>Expand all</a></span></h3>').replace('Introducere.pdf', 'Collapse all.pdf')
  const result = await extract(html)
  expect(result.courses[0].sections[0]).toMatchObject({ id: 'id:44', title: 'General' })
  expect(result.courses[0].sections[0].activities[1].title).toBe('Collapse all.pdf')
  expect(result.courses[0].sections[1].title).toBe('Informații generale')
  const legitimate = await extract(fixture.replace('>General</h3>', '>How to Collapse all sections</h3>'))
  expect(legitimate.courses[0].sections[0].title).toBe('How to Collapse all sections')
})
it('supports a visible legacy course header and div section wrapper for ASD without using browser title', async () => {
  const result = await extract('<header id="page-header"><div class="page-header-headings"><h2>ASD – IE 2</h2></div></header><main><div id="section-0" data-sectionid="0"><h3 class="sectionname">General</h3>' + activity('assign', 13, 'Teme proiect') + '</div></main>', '/course/view.php', '?id=239')
  expect(result.courses[0]).toMatchObject({ title: 'ASD – IE 2', url: 'https://elearning.unitbv.ro/course/view.php?id=239', sections: [{ id: 'number:0', title: 'General', activities: [{ type: 'assignment', title: 'Teme proiect' }] }] })
  expect(normalizeCourses(result.courses)[0].sections[0].activities).toHaveLength(1)
})

it('imports the confirmed ASD Page activity alongside Announcements using one stable genuine Moodle ID', async () => {
  const html = `<header id="page-header"><h1>ASD - IE 2</h1></header><main><li class="section" data-id="44" data-number="0"><h3 class="sectionname">General</h3><ul>${activity('forum', 11, 'Anunțuri')}${activity('page', 28673, 'Teme proiect', '<div class="due-date">Group A: 20 October; Group B: 25 October</div>')}</ul></li></main>`
  const capture = await extract(html, '/course/view.php', '?id=239')
  expect(capture.courses[0].sections[0].activities).toEqual([
    { title: 'Anunțuri', type: 'announcement', url: moduleUrl('forum', 11) },
    { title: 'Teme proiect', type: 'page', url: moduleUrl('page', 28673), moodleId: 28673 },
  ])
  const validated = normalizeCourses(capture.courses)
  expect(validateBrowserCourses(capture.courses)).toEqual(validated)
  importBrowserCourses([{ ...capture.courses[0], sections: undefined }], localStorage)
  importBrowserCourses(capture.courses, localStorage)
  importBrowserCourses(capture.courses, localStorage)
  const saved = readBrowserCourses(localStorage).snapshot
  expect(saved.records[0].sections![0].activities).toHaveLength(2)
  expect(browserCatalog(saved)[0].sections[0].activities[1]).toMatchObject({ type: 'page', modname: 'page', moodleId: 28673, id: moduleUrl('page', 28673) })
  expect(() => normalizeCourses([{ ...capture.courses[0], sections: [{ ...capture.courses[0].sections[0], activities: [{ title: 'Teme proiect', type: 'assignment', url: moduleUrl('page', 28673) }] }] }])).toThrow()
})

it('rejects foreign/malformed Page identities and Page deadlines rather than inventing assignment state', () => {
  const page = { title: 'Teme proiect', type: 'page', url: moduleUrl('page', 28673) }
  for (const invalid of [{ ...page, url: 'https://evil.example/mod/page/view.php?id=28673' }, { ...page, url: moduleUrl('page', 28673) + '&id=2' }, { ...page, url: moduleUrl('page', 28673).replace('28673', 'missing') }, { ...page, moodleId: 2 }, { ...page, deadlineText: 'Group-dependent date' }]) {
    expect(() => normalizeCourses([{ ...base, sections: [{ id: 'id:44', title: 'General', position: 0, activities: [invalid] }] }])).toThrow()
  }
})

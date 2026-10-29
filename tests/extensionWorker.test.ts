import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })
const extension = 'a'.repeat(32)
const record = { title: 'Course title from visible DOM', url: 'https://elearning.unitbv.ro/course/view.php?id=123', source: 'unitbv-visible-dom' }
async function worker() {
  const data: Record<string, any> = {}
  let inside: (...args: any[]) => unknown, outside: (...args: any[]) => unknown
  const chrome = {
    runtime: { id: extension, getURL: (file: string) => `chrome-extension://${extension}/${file}`,
      onMessage: { addListener: (fn: typeof inside) => { inside = fn } },
      onMessageExternal: { addListener: (fn: typeof outside) => { outside = fn } } },
    storage: { session: {
      get: vi.fn(async (keys: string | string[]) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(key => [key, structuredClone(data[key])]))),
      set: vi.fn(async (values: object) => { Object.assign(data, structuredClone(values)) }),
      remove: vi.fn(async (keys: string | string[]) => { (Array.isArray(keys) ? keys : [keys]).forEach(key => delete data[key]) }),
    } },
    tabs: { query: vi.fn(async () => [{ id: 1, url: 'https://elearning.unitbv.ro/my/' }]), create: vi.fn(async () => ({ id: 9 })) },
    scripting: { executeScript: vi.fn(async () => [{ result: { courses: [record], skipped: 0 } }]) },
  }
  vi.stubGlobal('chrome', chrome)
  await import('../extension/background.js')
  const internal = (message: object) => new Promise<any>(resolve => inside(message, { id: extension, url: chrome.runtime.getURL('popup.html') }, resolve))
  const sender = { url: 'http://localhost:5173/extension-import', origin: 'http://localhost:5173', tab: { id: 9 }, frameId: 0 }
  const external = (message: object, from = sender) => new Promise<any>(resolve => outside(message, from, resolve))
  return { chrome, data, internal, external, sender }
}

it('uses only narrowly scoped university access and registers no automatic content scripts', () => {
  const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'))
  expect(manifest.manifest_version).toBe(3)
  expect(manifest.permissions).toEqual(['scripting', 'storage'])
  expect(manifest.host_permissions).toEqual(['https://elearning.unitbv.ro/*'])
  expect(manifest.content_scripts).toBeUndefined()
  expect(manifest.externally_connectable.matches).toEqual(['http://localhost/extension-import', 'http://127.0.0.1/extension-import'])
})
it('performs no detection at startup, injects only on Detect, and consumes a reviewed transfer exactly once', async () => {
  const { chrome, data, internal, external, sender } = await worker()
  expect(chrome.tabs.query).not.toHaveBeenCalled()
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
  expect(await internal({ type: 'state' })).toMatchObject({ ok: true, courses: [] })
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
  expect(await internal({ type: 'detect' })).toMatchObject({ ok: true, courses: [record] })
  expect(chrome.scripting.executeScript).toHaveBeenCalledExactlyOnceWith({ target: { tabId: 1 }, files: ['content-script.js'] })
  expect(await internal({ type: 'import', origin: 'https://evil.example' })).toMatchObject({ ok: false })
  expect(await internal({ type: 'import', origin: 'http://localhost:5173' })).toMatchObject({ ok: true })
  const code = data.transfer.code
  expect(chrome.tabs.create.mock.calls[0][0].url).not.toContain(record.title)
  expect(await external({ type: 'review', code }, { ...sender, tab: { id: 99 } })).toMatchObject({ ok: false })
  expect(await external({ type: 'confirm', code })).toMatchObject({ ok: false })
  expect(await external({ type: 'review', code })).toMatchObject({ ok: true, courses: [record] })
  const concurrent = await Promise.all([external({ type: 'confirm', code }), external({ type: 'confirm', code })])
  expect(concurrent.filter(result => result.ok)).toHaveLength(1)
  expect(data.transfer).toBeUndefined()
  expect(await internal({ type: 'receipt' })).toMatchObject({ state: 'handedOff' })
  expect(await external({ type: 'result', code, state: 'success' }, { ...sender, tab: { id: 99 } })).toMatchObject({ ok: false })
  expect(await external({ type: 'result', code, state: 'success' })).toMatchObject({ ok: true })
  expect(await internal({ type: 'receipt' })).toEqual({ ok: true, state: 'success' })
})
it('keeps detection failures visible and rejects expired transfer codes', async () => {
  const { chrome, data, internal, external } = await worker()
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url: 'https://example.com' }])
  expect(await internal({ type: 'detect' })).toMatchObject({ ok: false, error: 'notUnitbv' })
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { error: 'unsupported' } }] as any)
  expect(await internal({ type: 'detect' })).toMatchObject({ ok: false, error: 'unsupported' })
  expect(data.detected).toBeUndefined()
  await internal({ type: 'detect' })
  await internal({ type: 'import', origin: 'http://localhost:5173' })
  data.transfer.createdAt = Date.now() - 600001
  expect(await external({ type: 'review', code: data.transfer.code })).toMatchObject({ ok: false, error: 'expired' })
})

it('supports both listing URLs and opens only the fixed recommended URL when explicitly requested', async () => {
  const { chrome, internal } = await worker()
  for (const path of ['/my/', '/my/courses.php']) {
    chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url: `https://elearning.unitbv.ro${path}` }])
    expect(await internal({ type: 'detect' })).toMatchObject({ ok: true, courses: [record] })
  }
  expect(chrome.tabs.create).not.toHaveBeenCalled()
  expect(await internal({ type: 'openCourses', url: 'https://evil.example' })).toMatchObject({ ok: true })
  expect(chrome.tabs.create).toHaveBeenCalledExactlyOnceWith({ url: 'https://elearning.unitbv.ro/my/courses.php' })
  const count = chrome.scripting.executeScript.mock.calls.length
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url: 'https://elearning.unitbv.ro/course/view.php?id=123' }])
  expect(await internal({ type: 'detect' })).toMatchObject({ ok: false, error: 'dashboardOnly' })
  expect(chrome.scripting.executeScript).toHaveBeenCalledTimes(count)
})

it('distinguishes injection/no-response failures from layout errors and returns only safe diagnostic fields', async () => {
  const { chrome, internal } = await worker()
  chrome.scripting.executeScript.mockRejectedValueOnce(new Error('private platform error text'))
  expect(await internal({ type: 'detect' })).toMatchObject({ ok: false, error: 'contentScriptFailure' })
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: undefined }] as any)
  expect(await internal({ type: 'detect' })).toMatchObject({ ok: false, error: 'contentScriptFailure' })
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { error: 'missingLinks', diagnostics: { attempts: 9, cards: 4,
    missingLinks: 4, html: 'do not return', student: 'do not return', layouts: ['courseIdCard', 'private text'] } } }] as any)
  const result = await internal({ type: 'detect' })
  expect(result).toMatchObject({ ok: false, error: 'missingLinks', diagnostics: { attempts: 9, cards: 4, missingLinks: 4, layouts: ['courseIdCard'] } })
  expect(JSON.stringify(result)).not.toContain('do not return')
  expect(JSON.stringify(result)).not.toContain('private text')
})

it('reads the current course only on Sync, reuses the same reviewed one-time transfer, and rejects listing pages for this action', async () => {
  const { chrome, internal, external, data } = await worker()
  expect(await internal({ type: 'syncCourse' })).toMatchObject({ ok: false, error: 'unsupportedPage' })
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url: record.url }])
  const detailed = { ...record, sections: [{ id: 'number:0', title: 'General', position: 0, activities: [
    { title: 'Document.pdf', type: 'file', extension: 'pdf', url: 'https://elearning.unitbv.ro/mod/resource/view.php?id=7' },
  ] }] }
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { courses: [detailed], skipped: 0 } }] as any)
  expect(await internal({ type: 'syncCourse' })).toMatchObject({ ok: true, courses: [detailed] })
  expect(chrome.scripting.executeScript).toHaveBeenCalledExactlyOnceWith({ target: { tabId: 1 }, files: ['course-page.js'] })
  expect(chrome.tabs.create).not.toHaveBeenCalled()
  await internal({ type: 'import', origin: 'http://localhost:5173' })
  const code = data.transfer.code
  expect(await external({ type: 'review', code })).toMatchObject({ ok: true, courses: [detailed] })
  expect(await external({ type: 'confirm', code })).toMatchObject({ ok: true, courses: [detailed] })
  expect(await external({ type: 'confirm', code })).toMatchObject({ ok: false })
})

it('accepts id=239 with empty activities, while identifying the exact missing-sections response condition', async () => {
  const { chrome, internal } = await worker()
  const url = 'https://elearning.unitbv.ro/course/view.php?id=239'
  chrome.tabs.query.mockResolvedValue([{ id: 1, url }])
  const context = { pathname: '/course/view.php', courseId: '239', headingExists: true, sectionCount: 0, activityCount: 0 }
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { courses: [{ ...record, url, sections: [] }], diagnostics: context, skipped: 0 } }] as any)
  expect(await internal({ type: 'syncCourse' })).toMatchObject({ ok: true, warning: 'emptyCourse', diagnostics: context })
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { courses: [{ ...record, url }], diagnostics: context, skipped: 0 } }] as any)
  expect(await internal({ type: 'syncCourse' })).toMatchObject({ ok: false, error: 'invalidResponseSchema', diagnostics: { ...context, reason: 'response_sections', field: 'courses[0].sections' } })
})

it.each([
  ['https://elearning.unitbv.ro/course/view.php', 'missingCourseId'],
  ['https://elearning.unitbv.ro/course/view.php?id=abc', 'missingCourseId'],
  ['https://elearning.unitbv.ro/course/view.php?id=239&id=240', 'missingCourseId'],
  ['https://elearning.unitbv.ro/my/courses.php?id=239', 'unsupportedPage'],
  ['https://elearning.unitbv.ro.evil.example/course/view.php?id=239', 'unsupportedPage'],
  ['http://elearning.unitbv.ro/course/view.php?id=239', 'unsupportedPage'],
])('rejects unsupported/malformed URL %s before script injection', async (url, error) => {
  const { chrome, internal } = await worker()
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url }])
  expect(await internal({ type: 'syncCourse' })).toMatchObject({ ok: false, error })
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
})

it('logs only allowlisted sync diagnostics when a validator rejects an activity type', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const { chrome, internal } = await worker()
  const url = 'https://elearning.unitbv.ro/course/view.php?id=239'
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1, url }])
  chrome.scripting.executeScript.mockResolvedValueOnce([{ result: { courses: [{ ...record, title: 'Do not log title', url,
    sections: [{ id: 'number:0', title: 'Do not log section', position: 0, activities: [{ title: 'Do not log document', type: 'file', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=12' }] }],
  }], diagnostics: { pathname: '/course/view.php', courseId: '239', headingExists: true, sectionCount: 1, activityCount: 1, privateText: 'Do not log private text' } } }] as any)
  const result = await internal({ type: 'syncCourse' })
  expect(result).toMatchObject({ ok: false, error: 'invalidResponseSchema', diagnostics: { reason: 'activity_type', field: 'courses.sections[0].activities[0].type' } })
  expect(log).toHaveBeenCalled()
  expect(JSON.stringify(log.mock.calls)).not.toContain('Do not log')
  log.mockRestore()
})

it('reports an unreadable active-tab URL distinctly and includes diagnostics without assuming an unsupported course', async () => {
  const { chrome, internal } = await worker()
  chrome.tabs.query.mockResolvedValueOnce([{ id: 1 }] as any)
  expect(await internal({ type: 'syncCourse' })).toMatchObject({ ok: false, error: 'extractionFailure', diagnostics: { pathname: '/unavailable', courseId: null, headingExists: null, reason: 'page_url_unavailable' } })
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
})

it('rejects unsupported submission/status messages without uploading, injecting scripts or changing saved data', async () => {
  const { chrome, data, internal, external } = await worker()
  const before = JSON.stringify(data)
  for (const type of ['submission', 'submitAssignment', 'submissionStatus']) {
    expect(await internal({ type })).toMatchObject({ ok: false })
    expect(await external({ type })).toMatchObject({ ok: false })
  }
  expect(JSON.stringify(data)).toBe(before)
  expect(chrome.tabs.create).not.toHaveBeenCalled()
  expect(chrome.tabs.query).not.toHaveBeenCalled()
  expect(chrome.scripting.executeScript).not.toHaveBeenCalled()
})

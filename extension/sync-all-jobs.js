import { activityLink } from './resource-schema.js'
import { inspectFolderPage } from './folder-page.js'
import { mergeFolderCapture } from './folder-jobs.js'
import { normalizeCourses, validateCourseCapture, UNITBV_COURSE_PATHS, HUB_ORIGINS } from './protocol.js'
import { safeDiagnostics } from './protocol.js'
import { safeReason, safeField, courseIdentity } from './validation.js'
import { syncAllError, syncAllSummary } from './sync-all-contract.js'

const KEY = 'syncAllJob', STEP_TIMEOUT = 25_000, JOB_TIMEOUT = 30 * 60_000
let stepTask = null, stepAbort = null, changes = Promise.resolve(), starting = false
const read = async () => { try { return (await chrome.storage.session.get(KEY))[KEY] } catch { throw new Error('syncAllStorage') } }
const terminal = job => ['completed', 'cancelled', 'interrupted'].includes(job.state)
const save = async job => { try { await chrome.storage.session.set({ [KEY]: job }) } catch { throw new Error('syncAllStorage') } }
function mutate(id, update) {
  const task = changes.then(async () => { const job = await read(); if (!job || job.id !== id) throw new Error('syncAllExpired'); const next = { ...update(job), sequence: (job.sequence || 0) + 1 }; await save(next); return next })
  changes = task.catch(() => {}); return task
}
export function publicSyncAllJob(job) {
  if (!job) return null
  return { id: job.id, sequence: job.sequence || 0, state: job.state, discovered: job.courses.length, processed: job.processed,
    successful: job.results.length, failed: job.failures.length, failures: job.failures,
    skippedCards: job.skippedCards, skippedActivities: job.skippedActivities,
    unified: job.unified === true, origin: job.origin, folders: job.folders || { discovered: 0, processed: 0, successful: 0, failed: 0, failures: [] }, discovery: job.discovery, captures: job.captures || [], current: job.current || '', courses: job.courses.map(course => ({ title: course.title, url: course.url })) }
}
function summary(job) { return syncAllSummary({ ...publicSyncAllJob(job), state: job.state }) }
async function closeOwned(job) {
  if (Number.isSafeInteger(job?.workerTabId)) await chrome.tabs.remove(job.workerTabId).catch(() => {})
}
const pause = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(done, ms)
  function done() { signal?.removeEventListener('abort', stop); resolve() }
  function stop() { clearTimeout(timer); signal.removeEventListener('abort', stop); reject(new Error('syncAllCancelled')) }
  if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true })
})
/** Membership filter only. Actual titles/professors still come from the existing overview parser. */
export function visibleOverviewLinks() {
  const roots = [...document.querySelectorAll('.block_myoverview, [data-region="myoverview"], [data-region="course-overview"]')]
  if (!roots.length) return null
  const visible = element => {
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (node.hidden || node.matches('.sr-only,.visually-hidden,.accesshide') || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0') return false
    }
    return element.getClientRects().length > 0
  }
  const urls = new Set()
  for (const root of roots) for (const link of root.querySelectorAll('a[href]')) {
    if (!visible(link)) continue
    try {
      const url = new URL(link.getAttribute('href'), location.href), ids = url.searchParams.getAll('id')
      if (url.origin === 'https://elearning.unitbv.ro' && !url.username && !url.password && url.pathname === '/course/view.php' && ids.length === 1 && /^[1-9]\d{0,11}$/.test(ids[0])) urls.add(`${url.origin}${url.pathname}?id=${ids[0]}`)
    } catch { /* Not an enrolled overview link. */ }
  }
  return [...urls]
}
async function discover() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  let url
  try { url = new URL(tab?.url) } catch { throw new Error('syncAllOverview') }
  if (url.origin !== 'https://elearning.unitbv.ro' || !UNITBV_COURSE_PATHS.includes(url.pathname)) throw new Error('syncAllOverview')
  const result = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-script.js'] }))?.[0]?.result
  if (result?.error) throw new Error(result.error === 'noCards' || result.error === 'noCourses' ? 'syncAllNoCourses' : 'syncAllUnsupported')
  const courses = normalizeCourses(result?.courses)
  const urls = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: visibleOverviewLinks }))?.[0]?.result
  if (!Array.isArray(urls)) throw new Error('syncAllUnsupported')
  const enrolled = new Set(urls.map(value => courseIdentity(value).url))
  const selected = courses.filter(course => enrolled.has(course.url)).map(({ sections: _sections, ...course }) => course)
  if (!selected.length) throw new Error('syncAllNoCourses')
  const discovery = { parsed: courses.length, enrolledLinks: enrolled.size,
    excludedIds: courses.filter(course => !enrolled.has(course.url)).map(course => courseIdentity(course.url).id),
    unparsedIds: [...enrolled].filter(url => !courses.some(course => course.url === url)).map(url => courseIdentity(url).id) }
  console.info('[Academic Hub bulk discovery]', discovery)
  return { courses: selected, discovery, skippedCards: (Number.isSafeInteger(result.skipped) && result.skipped >= 0 ? result.skipped : 0) + courses.length - selected.length }
}
function controller(sender, job) {
  return sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('sync-all.html') && sender.tab?.id === job.controllerTabId && (sender.frameId === undefined || sender.frameId === 0)
}
async function start(unified = false, origin) {
  if (unified && !HUB_ORIGINS.includes(origin)) throw new Error('syncAllTransfer')
  if (starting || stepTask || ['prepared', 'running', 'processing'].includes((await read())?.state)) throw new Error('syncAllBusy')
  starting = true
  try {
    const { documentJob, batchJob } = await chrome.storage.session.get(['documentJob', 'batchJob'])
    if (['downloading', 'ready'].includes(documentJob?.state) || ['pending', 'approved'].includes(batchJob?.state)) throw new Error('syncAllBusy')
    let discoveryTimer
    let discovery
    try { discovery = await Promise.race([discover(), new Promise((_, reject) => { discoveryTimer = setTimeout(() => reject(new Error('syncAllTimeout')), 10_000) })]) } finally { clearTimeout(discoveryTimer) }
    const job = { ...discovery, unified, ...(unified ? { origin, autoRunRequested: true } : {}), pendingFolders: [], folders: { discovered: 0, processed: 0, successful: 0, failed: 0, failures: [] }, id: crypto.randomUUID(), state: 'prepared', processed: 0, results: [], captures: [], failures: [], skippedActivities: 0, startedAt: Date.now(), workerTabId: null, controllerTabId: null }
    const tab = await chrome.tabs.create({ url: chrome.runtime.getURL('sync-all.html'), active: true })
    job.controllerTabId = tab.id
    try { await save(job) } catch (error) { await chrome.tabs.remove(tab.id).catch(() => {}); throw error }
    return { opened: true, job: publicSyncAllJob(job) }
  } finally { starting = false }
}
async function processNext(job) {
  const selected = job.courses[job.processed]
  if (!selected) return { job: publicSyncAllJob(job) }
  const abort = new AbortController(); stepAbort = abort
  let stage = 'navigation', captureDiagnostics
  let timeout
  const stopped = new Promise((_, reject) => {
    abort.signal.addEventListener('abort', () => reject(new Error('syncAllCancelled')), { once: true })
    timeout = setTimeout(() => { reject(new Error('syncAllTimeout')); abort.abort() }, STEP_TIMEOUT)
  })
  void stopped.catch(() => {})
  const bounded = promise => Promise.race([promise, stopped])
  const check = () => { if (abort.signal.aborted) throw new Error('syncAllCancelled') }
  try {
    await mutate(job.id, current => terminal(current) ? current : { ...current, state: 'processing', current: selected.title })
    check()
    if (!Number.isSafeInteger(job.workerTabId)) {
      const tab = await bounded(chrome.tabs.create({ url: selected.url, active: false }).then(tab => {
        if (abort.signal.aborted) void chrome.tabs.remove(tab.id).catch(() => {})
        return tab
      }))
      job.workerTabId = tab.id
      await mutate(job.id, current => terminal(current) ? current : { ...current, workerTabId: tab.id })
    } else await bounded(chrome.tabs.update(job.workerTabId, { url: selected.url, active: false }))
    check()
    while (true) {
      const tab = await bounded(chrome.tabs.get(job.workerTabId)); check()
      if (tab.status === 'complete') {
        let identity
        try { identity = courseIdentity(tab.url) } catch { throw new Error('syncAllRestricted') }
        if (identity.url !== selected.url) {
          // tabs.update can briefly expose the reused tab's previous completed document.
          // Wait only for that known prior course, never parse or follow an unexpected page.
          if (job.processed > 0 && identity.url === job.courses[job.processed - 1].url) { await bounded(pause(400, abort.signal)); continue }
          throw new Error('syncAllRestricted')
        }
        break
      }
      await bounded(pause(400, abort.signal))
    }
    stage = 'extraction'
    const result = (await bounded(chrome.scripting.executeScript({ target: { tabId: job.workerTabId }, files: ['course-page.js'] })))?.[0]?.result
    check()
    captureDiagnostics = safeDiagnostics(result?.diagnostics)
    if (result?.error) { captureDiagnostics = safeDiagnostics({ ...captureDiagnostics, reason: result.reason }); throw new Error(result.error === 'unsupportedPage' ? 'syncAllRestricted' : 'syncAllParse') }
    stage = 'validation'
    let course
    try { course = validateCourseCapture(result, selected.url) } catch (error) { captureDiagnostics = safeDiagnostics({ ...captureDiagnostics, reason: safeReason(error.reason), field: safeField(error.field) }); throw new Error('syncAllParse') }
    // Preserve a reliably visible overview professor when the course header has no professor.
    if (!course.professor && selected.professor) course.professor = selected.professor
    const skipped = Number.isSafeInteger(result.skipped) && result.skipped >= 0 ? result.skipped : 0
    stage = 'storage'
    job = await mutate(job.id, current => {
      if (terminal(current)) return current
      const next = { ...current, processed: current.processed + 1, results: [...current.results, course], ...folderQueue(current, course), captures: [...(current.captures || []), { courseId: courseIdentity(course.url).id, sectionCount: course.sections.length, activityCount: course.sections.reduce((count, section) => count + section.activities.length, 0) }], skippedActivities: current.skippedActivities + skipped, state: 'running', current: '' }
      // Leave room for the existing detected/transfer copies and Chrome 102's smaller session quota.
      const limit = Math.min(2 * 1024 * 1024, (chrome.storage.session.QUOTA_BYTES || 1024 * 1024) / 4)
      if (new TextEncoder().encode(JSON.stringify(next)).length > limit) throw new Error('syncAllLimit')
      return next
    })
  } catch (error) {
    console.info('[Academic Hub bulk failure]', { courseId: courseIdentity(selected.url).id, stage, error: syncAllError(error), diagnostics: captureDiagnostics })
    job = await mutate(job.id, current => terminal(current) ? current : { ...current, processed: current.processed + 1, failures: [...current.failures, { title: selected.title, url: selected.url, error: syncAllError(error), stage, diagnostics: captureDiagnostics }], state: 'running', current: '' })
    const removedTabId = job.workerTabId
    job = await mutate(job.id, current => ({ ...current, workerTabId: null }))
    await closeOwned({ workerTabId: removedTabId })
  } finally { clearTimeout(timeout); stepAbort = null }
  if (!terminal(job) && job.processed === job.courses.length && !job.pendingFolders?.length) job = await mutate(job.id, current => terminal(current) ? current : { ...current, state: 'completed', current: '' })
  if (terminal(job)) { await closeOwned(job); job = await mutate(job.id, current => ({ ...current, workerTabId: null })) }
  return { job: publicSyncAllJob(job) }
}
export async function syncAllInternal(message, sender) {
  const popup = sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('popup.html')
  if (message.type === 'syncAllStart' || message.type === 'syncAllUnifiedStart') { if (!popup) throw new Error('syncAllExpired'); return start(message.type === 'syncAllUnifiedStart', message.origin) }
  let job = await read()
  if (message.type === 'syncAllOpen') {
    if (!popup || !job) throw new Error('syncAllExpired')
    job = await mutate(job.id, current => ({ ...current, autoRunRequested: false }))
    try {
      const tab = await chrome.tabs.get(job.controllerTabId)
      if (tab.url !== chrome.runtime.getURL('sync-all.html')) throw new Error('syncAllExpired')
      await chrome.tabs.update(tab.id, { active: true }); return { opened: true }
    } catch {
      const tab = await chrome.tabs.create({ url: chrome.runtime.getURL('sync-all.html'), active: true })
      await mutate(job.id, current => ({ ...current, controllerTabId: tab.id }))
      return { opened: true }
    }
  }
  if (message.type === 'syncAllPopupStatus' || message.type === 'syncAllPopupCancel') {
    if (!popup) throw new Error('syncAllExpired')
    if (message.type === 'syncAllPopupStatus') {
      if (job && ((job.state === 'processing' && !stepTask) || Date.now() - job.startedAt > JOB_TIMEOUT && !terminal(job))) {
        stepAbort?.abort(); job = await mutate(job.id, current => ({ ...current, state: 'interrupted', current: '', autoRunRequested: false })); await closeOwned(job); job = await mutate(job.id, current => ({ ...current, workerTabId: null }))
      }
      return { job: publicSyncAllJob(job) }
    }
    if (!job || message.id !== job.id) throw new Error('syncAllExpired')
    stepAbort?.abort(); job = await mutate(job.id, current => terminal(current) ? current : { ...current, state: 'cancelled', autoRunRequested: false, current: '' }); await closeOwned(job); await mutate(job.id, current => ({ ...current, workerTabId: null })); return { job: publicSyncAllJob(job) }
  }
  if (!job || !controller(sender, job) || message.id !== job.id && message.type !== 'syncAllState') throw new Error('syncAllExpired')
  if ((job.state === 'processing' && !stepTask) || Date.now() - job.startedAt > JOB_TIMEOUT && !terminal(job)) {
    stepAbort?.abort()
    job = await mutate(job.id, current => ({ ...current, state: 'interrupted', current: '' }))
    await closeOwned(job); job = await mutate(job.id, current => ({ ...current, workerTabId: null }))
  }
  if (message.type === 'syncAllState') {
    // Consume the fresh click's one-use run ticket before responding. Refresh cannot replay it.
    let autoRun = false
    if (job.autoRunRequested) job = await mutate(job.id, current => { autoRun = current.autoRunRequested === true && current.state === 'prepared' && Date.now() - current.startedAt < 60_000; return { ...current, autoRunRequested: false } })
    return { job: publicSyncAllJob(job), ...(autoRun ? { autoRun: true } : {}) }
  }
  if (message.type === 'syncAllCancel') {
    stepAbort?.abort()
    job = await mutate(job.id, current => terminal(current) ? current : { ...current, state: 'cancelled', current: '' })
    await closeOwned(job); job = await mutate(job.id, current => ({ ...current, workerTabId: null }))
    return { job: publicSyncAllJob(job) }
  }
  if (message.type === 'syncAllNext') {
    if (stepTask || !['prepared', 'running'].includes(job.state)) throw new Error('syncAllBusy')
    stepTask = job.pendingFolders?.length ? processFolder(job) : processNext(job)
    try { return await stepTask } catch (error) { stepAbort?.abort(); await closeOwned(job); throw error } finally { stepTask = null }
  }
  if (message.type === 'syncAllImport') {
    if (!terminal(job) || !job.results.length || !HUB_ORIGINS.includes(message.origin)) throw new Error('syncAllTransfer')
    return { detected: { courses: normalizeCourses(job.results), mode: 'sync-all', syncAll: summary(job), at: Date.now(), skipped: job.skippedCards + job.skippedActivities } }
  }
  throw new Error('syncAllExpired')
}
export async function syncAllTabRemoved(tabId) {
  const job = await read()
  if (!job || terminal(job) || ![job.workerTabId, job.controllerTabId].includes(tabId)) return
  stepAbort?.abort()
  const cancelled = await mutate(job.id, current => ({ ...current, state: 'cancelled', current: '' }))
  await closeOwned(cancelled)
  await mutate(job.id, current => ({ ...current, workerTabId: null }))
}
export async function syncAllBusy() { return starting || Boolean(stepTask) || ['prepared', 'running', 'processing'].includes((await read())?.state) }

export async function syncAllAvailable() { return Boolean(await read()) }

function folderQueue(job, course) {
  if (!job.unified) return {}
  const folders = course.sections.flatMap(section => section.activities.filter(activity => activity.type === 'folder').map(activity => ({ courseUrl: course.url, url: activity.url, title: activity.title })))
  const unique = [...new Map(folders.map(folder => [folder.url, folder])).values()]
  return { pendingFolders: [...(job.pendingFolders || []), ...unique], folders: { ...job.folders, discovered: job.folders.discovered + unique.length } }
}
async function processFolder(job) {
  const folder = job.pendingFolders[0], abort = new AbortController(); stepAbort = abort
  let timeout
  const stopped = new Promise((_, reject) => { abort.signal.addEventListener('abort', () => reject(new Error('syncAllCancelled')), { once: true }); timeout = setTimeout(() => { reject(new Error('syncAllTimeout')); abort.abort() }, STEP_TIMEOUT) })
  void stopped.catch(() => {})
  const bounded = promise => Promise.race([promise, stopped])
  const check = () => { if (abort.signal.aborted) throw new Error('syncAllCancelled') }
  try {
    job = await mutate(job.id, current => terminal(current) ? current : { ...current, state: 'processing', current: folder.title }); check()
    if (!Number.isSafeInteger(job.workerTabId)) {
      const tab = await bounded(chrome.tabs.create({ url: folder.courseUrl, active: false }).then(tab => { if (abort.signal.aborted) void chrome.tabs.remove(tab.id).catch(() => {}); return tab }))
      job.workerTabId = tab.id
      await mutate(job.id, current => terminal(current) ? current : { ...current, workerTabId: tab.id })
    }
    const previousUrl = folder.courseUrl
    const previousCourse = value => { try { return courseIdentity(value).url === previousUrl } catch { return false } }
    await bounded(chrome.tabs.update(job.workerTabId, { url: folder.url, active: false })); check()
    while (true) {
      const tab = await bounded(chrome.tabs.get(job.workerTabId)); check()
      if (tab.status === 'complete') {
        let actual
        try { const link = activityLink(tab.url); if (link.module !== 'folder') throw new Error(); actual = link.url } catch { if (previousCourse(tab.url)) { await bounded(pause(400, abort.signal)); continue } throw new Error('syncAllRestricted') }
        if (actual === folder.url) break
        if (!previousCourse(tab.url)) throw new Error('syncAllRestricted')
      }
      await bounded(pause(400, abort.signal))
    }
    const result = (await bounded(chrome.scripting.executeScript({ target: { tabId: job.workerTabId }, func: inspectFolderPage, args: [folder.url] })))?.[0]?.result; check()
    if (result?.error) throw new Error(['folderEmpty', 'folderUnsupported', 'folderLimit'].includes(result.error) ? result.error : 'syncAllParse')
    const course = job.results.find(course => course.url === folder.courseUrl)
    const updated = mergeFolderCapture(course, folder.url, result)
    job = await mutate(job.id, current => {
      if (terminal(current)) return current
      const next = { ...current, state: 'running', current: '', pendingFolders: current.pendingFolders.slice(1), results: current.results.map(course => course.url === updated.url ? updated : course), captures: (current.captures || []).map(capture => capture.courseId === courseIdentity(updated.url).id ? { ...capture, activityCount: updated.sections.reduce((count, section) => count + section.activities.length, 0) } : capture),
        folders: { ...current.folders, processed: current.folders.processed + 1, successful: current.folders.successful + (result.requiresInteraction ? 0 : 1), failed: current.folders.failed + (result.requiresInteraction ? 1 : 0), failures: result.requiresInteraction ? [...current.folders.failures, { courseUrl: folder.courseUrl, folderUrl: folder.url, title: folder.title, error: 'folderPartial' }] : current.folders.failures } }
      const limit = Math.min(2 * 1024 * 1024, (chrome.storage.session.QUOTA_BYTES || 1024 * 1024) / 4)
      if (new TextEncoder().encode(JSON.stringify(next)).length > limit) throw new Error('syncAllLimit')
      return next
    })
  } catch (error) {
    job = await mutate(job.id, current => terminal(current) ? current : { ...current, state: 'running', current: '', pendingFolders: current.pendingFolders.slice(1), folders: { ...current.folders, processed: current.folders.processed + 1, failed: current.folders.failed + 1, failures: [...current.folders.failures, { courseUrl: folder.courseUrl, folderUrl: folder.url, title: folder.title, error: syncAllError(error) }] } })
    // Return to a known course URL before the next course step; never parse the failure destination.
  } finally { clearTimeout(timeout); stepAbort = null }
  // Release this owned tab so course traversal cannot see a stale folder URL as its previous course.
  const tabId = job.workerTabId
  job = await mutate(job.id, current => ({ ...current, workerTabId: null }))
  await closeOwned({ workerTabId: tabId })
  if (!terminal(job) && job.processed === job.courses.length && !job.pendingFolders.length) job = await mutate(job.id, current => ({ ...current, state: 'completed', current: '' }))
  return { job: publicSyncAllJob(job) }
}

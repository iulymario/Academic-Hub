import { folderInternal } from './folder-jobs.js'
import { syncAllInternal, syncAllTabRemoved, syncAllBusy, syncAllAvailable } from './sync-all-jobs.js'
import { syncAllError, syncAllSummary } from './sync-all-contract.js'
import { batchInternal, batchExternal, batchError } from './batch-jobs.js'
import { HUB_ORIGINS, UNITBV_COURSES_URL, UNITBV_COURSE_PATHS, hubSender, normalizeCourses, safeDiagnostics, validateCourseCapture } from './protocol.js'
import { courseIdentity, safeReason, safeField } from './validation.js'
import { documentInternal, documentExternal, documentError } from './document-jobs.js'

// Serialize mutations so simultaneous requests cannot consume the same transfer twice.
let queue = Promise.resolve()
function serialized(work) {
  const task = queue.then(work)
  queue = task.catch(() => {})
  return task
}
function safeError(error) {
  if (['unsupportedPage', 'missingCourseId', 'missingCourseTitle', 'extractionFailure', 'invalidResponseSchema', 'transferFailure'].includes(error?.message)) return error.message
  return ['documentBusy', 'folderEmpty', 'folderContext', 'folderUnsupported', 'folderLimit', 'syncAllBusy', 'courseOnly', 'noSections', 'tooManyActivities', 'notUnitbv', 'dashboardOnly', 'noCourses', 'noCards', 'missingLinks', 'contentScriptFailure', 'communicationError', 'unsupported', 'tooMany', 'invalidData', 'expired', 'unavailable'].includes(error?.message) ? error.message : 'failed'
}
function diagnosticError(code, context, reason, field = '') {
  const diagnostics = safeDiagnostics({ ...context, reason: safeReason(reason), field: safeField(field) })
  console.info('[Academic Hub sync failure]', diagnostics)
  return Object.assign(new Error(code), { diagnostics })
}
async function internal(message) {
  if (message.type === 'folderOpen' || message.type === 'folderInspect') {
    if (await syncAllBusy()) throw new Error('syncAllBusy')
    return folderInternal(message)
  }
  if (message.type === 'openHub') { if (!HUB_ORIGINS.includes(message.origin)) throw new Error('unavailable'); await chrome.tabs.create({ url: message.origin + '/' }); return { opened: true } }
  if (message.type === 'openCourses') {
    await chrome.tabs.create({ url: UNITBV_COURSES_URL })
    return { opened: true }
  }
  if (message.type === 'detect' || message.type === 'syncCourse') {
    if (await syncAllBusy()) throw new Error('syncAllBusy')
    await chrome.storage.session.remove(['detected', 'transfer', 'receipt'])
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    let url
    try { url = new URL(tab?.url) } catch {
      if (message.type === 'syncCourse') throw diagnosticError('extractionFailure', { pathname: '/unavailable', courseId: null, headingExists: null, sectionCount: 0, activityCount: 0 }, 'page_url_unavailable', 'url')
      throw new Error('notUnitbv')
    }
    const sync = message.type === 'syncCourse'
    if (url.origin !== 'https://elearning.unitbv.ro' && !sync) throw new Error('notUnitbv')
    let identity
    if (sync) {
      try { identity = courseIdentity(tab.url) } catch (error) {
        const reason = safeReason(error.reason)
        const diagnostics = safeDiagnostics({ pathname: url.pathname, courseId: url.searchParams.get('id'), headingExists: null, sectionCount: 0, activityCount: 0, reason, field: safeField(error.field) })
        console.info('[Academic Hub sync validation]', diagnostics)
        throw Object.assign(new Error(reason === 'course_id' ? 'missingCourseId' : 'unsupportedPage'), { diagnostics })
      }
    } else if (!UNITBV_COURSE_PATHS.includes(url.pathname)) throw new Error('dashboardOnly')
    const context = sync ? { pathname: url.pathname, courseId: identity.id, headingExists: null, sectionCount: 0, activityCount: 0 } : undefined
    let results
    try { results = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [sync ? 'course-page.js' : 'content-script.js'] }) }
    catch { throw sync ? diagnosticError('extractionFailure', context, 'extraction_exception') : new Error('contentScriptFailure') }
    const result = results?.[0]?.result
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw sync ? diagnosticError('invalidResponseSchema', context, 'response_schema') : new Error('contentScriptFailure')
    const diagnostics = safeDiagnostics(result.diagnostics || (sync ? { pathname: url.pathname, courseId: identity.id, headingExists: null } : undefined))
    if (result.error) throw Object.assign(new Error(safeError({ message: result.error })), { diagnostics: sync ? safeDiagnostics({ ...context, ...diagnostics, reason: safeReason(result.reason) }) : diagnostics })
    let courses
    try {
      courses = sync ? [validateCourseCapture(result, identity.url)] : normalizeCourses(result.courses)
    } catch (error) {
      const reason = safeReason(error.reason), field = safeField(error.field)
      const safe = safeDiagnostics({ ...diagnostics, reason, field })
      if (sync) console.info('[Academic Hub sync validation]', safe)
      throw Object.assign(new Error(sync ? 'invalidResponseSchema' : 'invalidData'), { diagnostics: safe })
    }
    const warning = sync && courses[0].sections.every(section => section.activities.length === 0) ? 'emptyCourse' : undefined
    if (sync) console.info('[Academic Hub sync validated]', diagnostics)
    const detected = { courses, skipped: Number.isSafeInteger(result.skipped) ? result.skipped : 0, diagnostics, ...(warning ? { warning } : {}), at: Date.now() }
    await chrome.storage.session.set({ detected })
    return detected
  }
  if (message.type === 'state') {
    const syncAll = await syncAllAvailable()
    const { detected } = await chrome.storage.session.get('detected')
    const { receipt } = await chrome.storage.session.get('receipt')
    const { documentJob } = await chrome.storage.session.get('documentJob')
    const { batch } = await batchInternal({ type: 'batchPopupState' })
    if (detected && Date.now() - detected.at < 600000) return { ...detected, syncAllAvailable: syncAll, pending: Boolean(receipt), ...(documentJob ? { documentJob } : {}), ...(batch ? { batch } : {}) }
    await chrome.storage.session.remove(['detected', 'transfer', 'receipt'])
    return { courses: [], syncAllAvailable: syncAll, ...(documentJob ? { documentJob } : {}), ...(batch ? { batch } : {}) }
  }
  if (message.type === 'import') {
    if (!HUB_ORIGINS.includes(message.origin)) throw new Error('unavailable')
    const { detected } = await chrome.storage.session.get('detected')
    if (!detected || Date.now() - detected.at >= 600000) throw new Error('expired')
    const courses = normalizeCourses(detected.courses)
    const code = crypto.randomUUID()
    const transfer = { code, courses, ...(detected.mode === 'sync-all' ? { syncAll: syncAllSummary(detected.syncAll) } : {}), origin: message.origin, createdAt: Date.now(), tabId: null }
    // The only local tab opened is a review page. It receives no course data in its URL.
    await chrome.storage.session.set({ transfer, receipt: { state: 'waiting' } })
    try {
      const tab = await chrome.tabs.create({ url: `${message.origin}/extension-import#extension=${chrome.runtime.id}&transfer=${code}` })
      transfer.tabId = tab.id
      await chrome.storage.session.set({ transfer })
    } catch { await chrome.storage.session.remove('transfer'); throw new Error('unavailable') }
    return { opened: true }
  }
  if (message.type === 'receipt') return { state: (await chrome.storage.session.get('receipt')).receipt?.state || 'waiting' }
  throw new Error('invalidData')
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (typeof message?.type === 'string' && message.type.startsWith('syncAll')) {
    if (sender.id !== chrome.runtime.id || ![chrome.runtime.getURL('popup.html'), chrome.runtime.getURL('sync-all.html')].includes(sender.url)) return false
    const work = async () => {
      const result = await syncAllInternal(message, sender)
      if (message.type === 'syncAllImport') {
        await chrome.storage.session.set({ detected: result.detected })
        return internal({ type: 'import', origin: message.origin })
      }
      return result
    }
    const action = message.type === 'syncAllStart' || message.type === 'syncAllUnifiedStart' || message.type === 'syncAllImport' ? serialized(work) : work()
    action.then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: syncAllError(error) }))
    return true
  }

  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('popup.html')) return false
  if (typeof message?.type === 'string' && message.type.startsWith('batch')) {
    serialized(async () => { if (message.type === 'batchApprove' && await syncAllBusy()) throw new Error('documentBusy'); return batchInternal(message) }).then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: batchError(error) }))
    return true
  }
  if (typeof message?.type === 'string' && message.type.startsWith('document')) {
    const action = message.type === 'documentState' || message.type === 'documentCancel' ? documentInternal(message) : serialized(async () => { if (message.type === 'documentStart' && await syncAllBusy()) throw new Error('documentBusy'); return documentInternal(message) })
    action.then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: documentError(error) }))
    return true
  }
  serialized(() => internal(message)).then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: safeError(error), diagnostics: safeDiagnostics(error?.diagnostics) }))
  return true
})
chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (typeof message?.type === 'string' && message.type.startsWith('batch')) {
    serialized(() => batchExternal(message, sender)).then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: batchError(error) }))
    return true
  }
  if (typeof message?.type === 'string' && message.type.startsWith('document')) {
    serialized(() => documentExternal(message, sender)).then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: documentError(error) }))
    return true
  }
  serialized(async () => {
    const { transfer, receipt } = await chrome.storage.session.get(['transfer', 'receipt'])
    if (message?.type === 'result') {
      if (!receipt?.binding || receipt.binding.code !== message.code || !hubSender(sender, receipt.binding) ||
          !['success', 'failed'].includes(message.state)) throw new Error('expired')
      await chrome.storage.session.set({ receipt: { state: message.state } })
      return {}
    }
    if (!transfer || typeof message?.code !== 'string' || transfer.code !== message.code || !hubSender(sender, transfer)) throw new Error('expired')
    if (message.type === 'review') {
      await chrome.storage.session.set({ transfer: { ...transfer, reviewed: true }, receipt: { state: 'ready' } })
      return { courses: normalizeCourses(transfer.courses), ...(transfer.syncAll ? { syncAll: syncAllSummary(transfer.syncAll) } : {}) }
    }
    if (message.type === 'confirm') {
      if (transfer.reviewed !== true) throw new Error('invalidData')
      // Confirmation is required in the bound website tab before this one-time handoff.
      const courses = normalizeCourses(transfer.courses)
      await chrome.storage.session.remove('transfer')
      const { code, origin, createdAt, tabId } = transfer
      await chrome.storage.session.set({ receipt: { state: 'handedOff', binding: { code, origin, createdAt, tabId } } })
      return { courses, ...(transfer.syncAll ? { syncAll: syncAllSummary(transfer.syncAll) } : {}) }
    }
    throw new Error('invalidData')
  }).then(result => respond({ ok: true, ...result }), error => respond({ ok: false, error: error?.message === 'invalidData' ? 'invalidResponseSchema' : safeError(error), diagnostics: safeDiagnostics({ reason: error?.reason, field: error?.field }) }))
  return true
})

chrome.tabs.onRemoved?.addListener(tabId => { void syncAllTabRemoved(tabId).catch(() => {}) })

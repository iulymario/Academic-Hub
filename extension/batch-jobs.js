import { batchPlan, BATCH_TTL, BATCH_ERRORS } from './batch-contract.js'
import { HUB_ORIGINS, hubSender } from './protocol.js'
import { courseIdentity } from './validation.js'
import { documentError, documentInternal, startDocumentJob } from './document-jobs.js'

export const batchError = error => BATCH_ERRORS.includes(error?.message) ? error.message : documentError(error)
const read = async () => (await chrome.storage.session.get('batchJob')).batchJob
const active = job => job && Date.now() >= job.createdAt && Date.now() - job.createdAt < BATCH_TTL && ['pending', 'approved'].includes(job.state)
export async function batchInternal(message) {
  const batch = await read()
  if (message.type === 'batchPopupState') return { batch: active(batch) ? { id: batch.code, title: batch.plan.course.title, courseId: batch.plan.courseId, count: batch.plan.items.length, origin: batch.origin, state: batch.state } : null }
  if (!active(batch) || message.id !== batch.code) throw new Error('batchExpired')
  if (message.type === 'batchApprove') {
    if (batch.state !== 'pending') throw new Error('batchInvalid')
    const { documentJob } = await chrome.storage.session.get('documentJob')
    if (documentJob && ['downloading', 'ready'].includes(documentJob.state) && (!documentJob.expiresAt || documentJob.expiresAt > Date.now())) throw new Error('documentBusy')
    // Query existing matching university tabs only. Never open/crawl a university page for a batch.
    const tabs = await chrome.tabs.query({ url: 'https://elearning.unitbv.ro/course/view.php*' })
    let tab = tabs.find(value => { try { return courseIdentity(value.url).url === batch.plan.courseUrl } catch { return false } })
    if (!tab) {
      const parents = new Set(batch.plan.course.sections.flatMap(section => section.activities).filter(activity => batch.plan.items.some(item => item.resourceUrl === activity.url)).map(activity => activity.parentFolderUrl))
      // A folder-only batch may use its already-open official folder tab. Never navigate.
      if (parents.size === 1 && !parents.has(undefined)) {
        const [parent] = parents
        const folderTabs = await chrome.tabs.query({ url: 'https://elearning.unitbv.ro/mod/folder/view.php*' })
        tab = folderTabs.find(value => { try { const url = new URL(value.url); return url.origin === 'https://elearning.unitbv.ro' && !url.username && !url.password && url.pathname === '/mod/folder/view.php' && url.searchParams.getAll('id').length === 1 && `${url.origin}${url.pathname}?id=${url.searchParams.get('id')}` === parent } catch { return false } })
      }
    }
    if (!tab) throw new Error('batchNoTab')
    await chrome.storage.session.set({ batchJob: { ...batch, state: 'approved', universityTabId: tab.id } })
    return { approved: true }
  }
  if (message.type === 'batchDecline') {
    await cancel(batch); return { cancelled: true }
  }
  throw new Error('batchInvalid')
}
async function cancel(batch) {
  await chrome.storage.session.set({ batchJob: { ...batch, state: 'cancelled' } })
  const { documentJob } = await chrome.storage.session.get('documentJob')
  if (documentJob?.batchId === batch.code && ['downloading', 'ready'].includes(documentJob.state)) {
    await documentInternal({ type: 'documentCancel', jobId: documentJob.id })
  }
}
export async function batchExternal(message, sender) {
  if (message.type === 'batchPropose') {
    // This accepts a proposal, never permission to fetch. Only a subsequent own-popup click authorizes it.
    const binding = { origin: sender.origin || new URL(sender.url).origin, tabId: sender.tab?.id, createdAt: Date.now() }
    if (!HUB_ORIGINS.includes(binding.origin) || !Number.isSafeInteger(binding.tabId) || !hubSender(sender, binding)) throw new Error('batchInvalid')
    if (active(await read())) throw new Error('batchBusy')
    let plan
    try { plan = batchPlan(message.course) } catch (error) { throw new Error(error?.message === 'batchLimit' ? 'batchLimit' : 'batchInvalid') }
    if (!plan.items.length) throw new Error('batchInvalid')
    const batch = { ...binding, code: crypto.randomUUID(), state: 'pending', plan }
    await chrome.storage.session.set({ batchJob: batch })
    return { code: batch.code, state: 'pending' }
  }
  const batch = await read()
  if (batch?.state === 'cancelled' && message.type === 'batchStatus' && message.code === batch.code && hubSender(sender, batch, Date.now(), BATCH_TTL)) return { state: 'cancelled', job: null }
  if (!active(batch) || message.code !== batch.code || !hubSender(sender, batch, Date.now(), BATCH_TTL)) throw new Error('batchExpired')
  if (message.type === 'batchCancel') { await cancel(batch); return { cancelled: true } }
  if (message.type === 'batchStatus') {
    let job = null
    const { documentJob } = await chrome.storage.session.get('documentJob')
    if (documentJob?.batchId === batch.code) job = (await documentInternal({ type: 'documentState' })).job
    return { state: batch.state, job }
  }
  if (batch.state !== 'approved') throw new Error('batchInvalid')
  if (message.type === 'batchNext') {
    const item = batch.plan.items.find(value => value.resourceUrl === message.resourceUrl)
    if (!item) throw new Error('batchInvalid')
    const attempts = batch.attempts?.[item.resourceUrl] || 0
    if (attempts >= 2) throw new Error('batchInvalid')
    if (attempts) {
      const { documentJob } = await chrome.storage.session.get('documentJob')
      if (documentJob?.batchId !== batch.code || documentJob.resourceUrl !== item.resourceUrl || documentJob.state !== 'failed' ||
          !['documentNetwork', 'documentTimeout', 'documentTemporary'].includes(documentJob.error)) throw new Error('batchInvalid')
    }
    const section = batch.plan.course.sections.find(value => value.id === item.sectionId)
    const activity = section.activities.find(value => value.url === item.resourceUrl)
    const { job } = await startDocumentJob(batch.plan.course, section, activity, batch.universityTabId, batch.code)
    await chrome.storage.session.set({ batchJob: { ...batch, attempts: { ...batch.attempts, [item.resourceUrl]: attempts + 1 } } })
    // Consent was granted for this finite resource list, by this website tab and the extension popup.
    await chrome.storage.session.set({ documentTransfer: { code: batch.code, origin: batch.origin, createdAt: Date.now(), tabId: batch.tabId, jobId: job.id, offset: 0, authorized: true } })
    return { jobId: job.id }
  }
  if (message.type === 'batchFinish') {
    const { documentJob } = await chrome.storage.session.get('documentJob')
    if (documentJob?.batchId === batch.code && ['downloading', 'ready'].includes(documentJob.state)) throw new Error('documentBusy')
    await chrome.storage.session.set({ batchJob: { ...batch, state: 'finished' } })
    await chrome.storage.session.remove('documentTransfer')
    return { finished: true }
  }
  throw new Error('batchInvalid')
}

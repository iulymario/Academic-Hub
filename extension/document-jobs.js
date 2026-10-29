import { BATCH_TTL } from './batch-contract.js'
import { HUB_ORIGINS, TRANSFER_TTL, hubSender, normalizeCourses } from './protocol.js'
import { courseIdentity } from './validation.js'
import { documentManifest, fileResource, decodeChunk, MAX_DOCUMENT_BYTES, DOCUMENT_CHUNK_BYTES } from './document-contract.js'
import { stagedFile, clearExpiredFiles } from './document-store.js'
import { downloadInPage } from './download-in-page.js'

const codes = ['documentTemporary', 'documentUnsupported', 'documentRestricted', 'documentNetwork', 'documentHttp', 'documentContent', 'documentTooLarge', 'documentName',
  'documentCancelled', 'documentStorage', 'documentInvalid', 'documentBusy', 'documentExpired', 'documentTimeout']
export const documentError = error => codes.includes(error?.message) ? error.message : 'documentNetwork'
async function getJob() { return (await chrome.storage.session.get('documentJob')).documentJob }
async function setJob(job) { await chrome.storage.session.set({ documentJob: job }) }

async function activeJob(job) { const current = await getJob(); return current?.id === job.id && current.state === 'downloading' }
async function run(job) {
  try {
    const results = await chrome.scripting.executeScript({ target: { tabId: job.tabId }, world: 'ISOLATED', func: downloadInPage,
      args: [{ jobId: job.id, courseId: job.courseId, resourceUrl: job.resourceUrl, ...(job.parentFolderUrl ? { parentFolderUrl: job.parentFolderUrl } : {}) }] })
    const result = results?.[0]?.result
    if (!await activeJob(job)) return
    if (!result || result.error) throw Object.assign(new Error(result?.error || 'documentNetwork'), { retryAfter: result?.retryAfter })
    const manifest = documentManifest({ ...result, courseId: job.courseId, courseUrl: job.courseUrl, resourceUrl: job.resourceUrl, ...(job.parentFolderUrl ? { parentFolderUrl: job.parentFolderUrl } : {}), sectionId: job.sectionId, sectionTitle: job.sectionTitle })
    const bytes = decodeChunk(result.base64, MAX_DOCUMENT_BYTES)
    if (bytes.length !== manifest.size) throw new Error('documentInvalid')
    const blob = new Blob([bytes], { type: manifest.mime }), expiresAt = Date.now() + TRANSFER_TTL
    await stagedFile(job.id, { blob, expiresAt })
    if (!await activeJob(job)) { await stagedFile(job.id, null); return }
    await setJob({ ...job, state: 'ready', received: manifest.size, total: manifest.size, manifest, expiresAt })
  } catch (error) {
    if (!await activeJob(job)) return
    const code = documentError(error)
    await setJob({ ...job, state: code === 'documentRestricted' ? 'restricted' : code === 'documentCancelled' ? 'cancelled' : 'failed', error: code, ...(code === 'documentTemporary' && Number.isSafeInteger(error.retryAfter) ? { retryAfter: error.retryAfter } : {}) })
    await stagedFile(job.id, null).catch(() => {})
  }
}
export async function startDocumentJob(course, section, activity, tabId, batchId) {
  const current = await getJob()
  if (current && ['downloading', 'ready'].includes(current.state) && (!current.expiresAt || current.expiresAt > Date.now())) throw new Error('documentBusy')
  await clearExpiredFiles()
  const identity = courseIdentity(course.url), resourceUrl = fileResource(activity), tab = { id: tabId }
  const job = { id: crypto.randomUUID(), courseId: identity.id, courseUrl: identity.url, resourceUrl,
    ...(activity.parentFolderUrl ? { parentFolderUrl: activity.parentFolderUrl } : {}), sectionId: section.id, sectionTitle: section.title, state: 'downloading', ...(batchId ? { batchId } : {}), startedAt: Date.now(), received: 0, total: null, tabId: tab.id }
  await setJob(job)
  // Return promptly: cancellation/progress never queue behind the fetch.
  void run(job).catch(async () => { if (!await activeJob(job)) return; await setJob({ ...job, state: 'failed', error: 'documentStorage' }).catch(() => {}) })
  return { job }
}
export async function documentInternal(message) {
  if (message.type === 'documentStart') {
    const { batchJob } = await chrome.storage.session.get('batchJob')
    if (batchJob?.state === 'approved' && Date.now() - batchJob.createdAt < BATCH_TTL) throw new Error('documentBusy')
    const current = await getJob()
    if (current && ['downloading', 'ready'].includes(current.state) && (!current.expiresAt || current.expiresAt > Date.now())) throw new Error('documentBusy')
    await clearExpiredFiles()
    const { detected } = await chrome.storage.session.get('detected')
    if (!detected || Date.now() - detected.at >= TRANSFER_TTL) throw new Error('documentExpired')
    const course = normalizeCourses(detected.courses).find(value => value.url === message.courseUrl)
    const section = course?.sections?.find(value => value.activities.some(activity => activity.url === message.resourceUrl))
    const activity = section?.activities.find(value => value.url === message.resourceUrl)
    if (!activity) throw new Error('documentUnsupported')
    const resourceUrl = fileResource(activity), identity = courseIdentity(course.url)
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    let onCourse = false
    try { onCourse = courseIdentity(tab?.url).url === identity.url } catch { /* A known folder page is checked separately. */ }
    let onFolder = false
    try { const current = new URL(tab?.url); onFolder = Boolean(activity.parentFolderUrl && current.origin === 'https://elearning.unitbv.ro' && current.pathname === '/mod/folder/view.php' && current.searchParams.getAll('id').length === 1 && `${current.origin}${current.pathname}?id=${current.searchParams.get('id')}` === activity.parentFolderUrl) } catch { /* Unsupported context. */ }
    if (!onCourse && !onFolder) throw new Error('documentRestricted')
    return startDocumentJob(course, section, activity, tab.id)
  }
  const job = await getJob()
  if (message.type === 'documentState') {
    if (!job) return { job: null }
    if (job.state === 'downloading' && Date.now() - job.startedAt > 30000) {
      const failed = { ...job, state: 'failed', error: 'documentTimeout' }; await setJob(failed); return { job: failed }
    }
    if (job.state === 'ready' && job.expiresAt <= Date.now()) {
      await stagedFile(job.id, null); const failed = { ...job, state: 'failed', error: 'documentExpired' }; await setJob(failed); return { job: failed }
    }
    if (job.state === 'downloading') {
      try {
        const result = await chrome.scripting.executeScript({ target: { tabId: job.tabId }, world: 'ISOLATED', func: id => {
          const active = globalThis.__academicHubDocumentJob
          return active?.id === id ? { received: active.received, total: active.total, stage: active.stage } : null
        }, args: [job.id] })
        const value = result?.[0]?.result
        if (value && Number.isSafeInteger(value.received) && value.received >= 0 && value.received <= MAX_DOCUMENT_BYTES) {
          return { job: { ...job, received: value.received, total: Number.isSafeInteger(value.total) && value.total > 0 && value.total <= MAX_DOCUMENT_BYTES ? value.total : null } }
        }
      } catch { /* The main download task reports a navigation/network failure. */ }
    }
    return { job }
  }
  if (!job || message.jobId !== job.id) throw new Error('documentExpired')
  if (message.type === 'documentCancel') {
    if (!['downloading', 'ready'].includes(job.state)) throw new Error('documentInvalid')
    await setJob({ ...job, state: 'cancelled', error: 'documentCancelled' })
    await chrome.storage.session.remove('documentTransfer')
    try { await chrome.scripting.executeScript({ target: { tabId: job.tabId }, world: 'ISOLATED', func: id => { const value = globalThis.__academicHubDocumentJob; if (value?.id === id) value.controller.abort() }, args: [job.id] }) } catch { /* A closed tab has already cancelled its fetch. */ }
    await stagedFile(job.id, null)
    return { job: { ...job, state: 'cancelled', error: 'documentCancelled' } }
  }
  if (message.type === 'documentImport') {
    if (job.batchId) throw new Error('documentBusy')
    if (job.state !== 'ready' || job.expiresAt <= Date.now() || !HUB_ORIGINS.includes(message.origin)) throw new Error('documentExpired')
    const transfer = { code: crypto.randomUUID(), origin: message.origin, createdAt: Date.now(), tabId: null, jobId: job.id, offset: 0, authorized: false }
    await chrome.storage.session.set({ documentTransfer: transfer })
    let tab
    try { tab = await chrome.tabs.create({ url: `${message.origin}/extension-import#extension=${chrome.runtime.id}&transfer=${transfer.code}&document=1` }) }
    catch { await chrome.storage.session.remove('documentTransfer'); throw new Error('documentNetwork') }
    transfer.tabId = tab.id; await chrome.storage.session.set({ documentTransfer: transfer })
    return { opened: true }
  }
  throw new Error('documentInvalid')
}

export async function documentExternal(message, sender) {
  const { documentTransfer: transfer } = await chrome.storage.session.get('documentTransfer'), job = await getJob()
  if (!transfer || transfer.code !== message.code || !hubSender(sender, transfer) || !job || job.id !== transfer.jobId || job.state !== 'ready' || job.expiresAt <= Date.now()) throw new Error('documentExpired')
  if (message.type === 'documentReview') return { manifest: documentManifest(job.manifest) }
  if (message.type === 'documentAuthorize') { transfer.authorized = true; await chrome.storage.session.set({ documentTransfer: transfer }); return { manifest: documentManifest(job.manifest) } }
  if (message.type === 'documentCancelTransfer') {
    await chrome.storage.session.remove('documentTransfer'); return { cancelled: true }
  }
  if (!transfer.authorized) throw new Error('documentRestricted')
  if (message.type === 'documentChunk') {
    if (!Number.isSafeInteger(message.offset) || message.offset !== transfer.offset || message.offset >= job.manifest.size) throw new Error('documentInvalid')
    const value = await stagedFile(job.id)
    if (!value?.blob || value.expiresAt <= Date.now()) throw new Error('documentExpired')
    const bytes = new Uint8Array(await value.blob.slice(message.offset, message.offset + DOCUMENT_CHUNK_BYTES).arrayBuffer())
    let binary = ''; for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
    transfer.offset += bytes.length; await chrome.storage.session.set({ documentTransfer: transfer })
    return { base64: btoa(binary), offset: message.offset, nextOffset: transfer.offset }
  }
  if (message.type === 'documentComplete') {
    if (transfer.offset !== job.manifest.size || message.sha256 !== job.manifest.sha256) throw new Error('documentInvalid')
    await setJob({ ...job, state: 'downloaded' }); await chrome.storage.session.remove('documentTransfer'); await stagedFile(job.id, null)
    return { saved: true }
  }
  throw new Error('documentInvalid')
}

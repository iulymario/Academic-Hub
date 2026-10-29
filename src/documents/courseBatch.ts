import { getWorkspace } from '../data/workspace'
import { batchPlan } from '../../extension/batch-contract.js'
import type { BatchPlan, BatchFailure, BatchItem } from '../../extension/batch-contract.js'
import { MAX_DOCUMENT_BYTES } from '../../extension/document-contract.js'
import { requestExtensionBatch } from '../providers/extensionBridge'
import type { ExtensionTransfer } from '../providers/extensionBridge'
import { listDocuments, getDocumentBlob } from '../data/documentStorage'
import { blobBytes } from './files'
import { sha256 } from './unitbvDocuments'
import { transferUNITBVDocument } from './extensionDocumentTransfer'

export interface BatchProgress { stage: 'preparing' | 'approval' | 'downloading' | 'backoff' | 'finished' | 'cancelled'; completed: number; total: number; bytes: number; downloaded: number; reused: number; failures: number; title: string }
export interface BatchReport extends BatchProgress { failed: BatchFailure[]; documentIds: string[]; cancelled: boolean }
export function batchFailure(error: unknown) {
  const key = error instanceof Error ? error.message : ''
  return /^(?:batchDownload\.|unitbvDownload\.)/.test(key) ? key :
    /^document(?:Temporary|Unsupported|Restricted|Network|Http|Content|TooLarge|Name|Cancelled|Storage|Invalid|Busy|Expired|Timeout)$/.test(key) ? `batchDownload.errors.${key}` : 'batchDownload.transfer'
}
export function batchDelay(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new Error('batchDownload.errors.batchCancelled')); return }
    const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(new Error('batchDownload.errors.batchCancelled')) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, milliseconds)
    signal.addEventListener('abort', abort, { once: true })
  })
}
/** Explicit finite, sequential orchestration. The existing individual fetch/transfer/storage path does all file work. */
export async function runCourseBatch(plan: BatchPlan, options: {
  extension: string | null; refresh: boolean; signal: AbortSignal; progress: (value: BatchProgress) => void
  owner?: string
  includeLocalUploads?: boolean
  delay?: typeof batchDelay
}): Promise<BatchReport> {
  const owner = options.owner || getWorkspace()
  const delay = options.delay || batchDelay, signal = options.signal
  const check = () => { if (signal.aborted) throw new Error('batchDownload.errors.batchCancelled') }
  const failed: BatchFailure[] = plan.rejected.map(value => ({ ...value, error: batchFailure(new Error(value.error)) }))
  const documentIds: string[] = [], queue: BatchItem[] = []
  const progress: BatchProgress = { stage: 'preparing', completed: failed.length, total: plan.items.length + failed.length, bytes: 0, downloaded: 0, reused: 0, failures: failed.length, title: '' }
  const emit = () => options.progress({ ...progress, failures: failed.length })
  let transfer: ExtensionTransfer | null = null, cancelled = false, finished = false
  const cancelBound = () => { if (transfer?.code) void requestExtensionBatch(transfer, 'batchCancel').catch(() => {}) }
  signal.addEventListener('abort', cancelBound, { once: true })
  let index = 0
  try {
    emit(); check()
    const key = `unitbv-browser:unitbv-visible-${plan.courseId}`
    const local = (await listDocuments(owner)).filter(document => document.courseKey === key)
    // Local uploads/demo files remain eligible, never files from other courses or failed older UNITBV copies.
    if (options.includeLocalUploads !== false) documentIds.push(...local.filter(document => document.origin === 'upload' || document.origin === 'demo').map(document => document.id))
    for (const item of plan.items) {
      check()
      const existing = local.find(document => document.origin === 'unitbv' && document.resourceId === item.resourceUrl && document.sourceSectionId === item.sectionId)
      const blob = !options.refresh && existing?.sha256 ? await getDocumentBlob(existing.id, owner) : undefined
      if (blob && blob.size === existing!.size && blob.size <= MAX_DOCUMENT_BYTES && await sha256(await blobBytes(blob)) === existing!.sha256) {
        documentIds.push(existing!.id); progress.reused++; progress.completed++; emit()
      } else queue.push(item)
    }
    if (queue.length) {
      if (!options.extension) throw new Error('batchDownload.pairing')
      transfer = { extension: options.extension, code: '', kind: 'batch' }
      const urls = new Set(queue.map(item => item.resourceUrl))
      const requested = batchPlan({ ...plan.course, sections: plan.course.sections!.map(section => ({ ...section, activities: section.activities.filter(activity => urls.has(activity.url) || plan.course.sections!.flatMap(value => value.activities).some(child => urls.has(child.url) && child.parentFolderUrl === activity.url)) })) })
      const proposal = await requestExtensionBatch(transfer, 'batchPropose', { course: requested.course })
      if (typeof proposal.code !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(proposal.code)) throw new Error('batchDownload.transfer')
      transfer = { ...transfer, code: proposal.code }; progress.stage = 'approval'; emit()
      const approvalDeadline = Date.now() + 5 * 60 * 1000
      while (true) {
        check()
        const response = await requestExtensionBatch(transfer, 'batchStatus')
        if (response.state === 'cancelled') throw new Error('batchDownload.errors.batchCancelled')
        if (response.state === 'approved') break
        if (response.state !== 'pending' || Date.now() > approvalDeadline) throw new Error('batchDownload.errors.batchExpired')
        await delay(750, signal)
      }
      for (; index < queue.length; index++) {
        const item = queue[index]
        check(); progress.title = item.title; progress.stage = 'downloading'; emit()
        try {
          for (let attempt = 0; ; attempt++) {
            try {
              const started = await requestExtensionBatch(transfer, 'batchNext', { resourceUrl: item.resourceUrl })
              if (typeof started.jobId !== 'string') throw new Error('batchDownload.transfer')
              while (true) {
                check()
                const state = await requestExtensionBatch(transfer, 'batchStatus')
                if (state.state === 'cancelled') throw new Error('batchDownload.errors.batchCancelled')
                const job = state.job as { id?: unknown; state?: unknown; received?: unknown; error?: unknown; retryAfter?: unknown } | null
                if (state.state !== 'approved' || !job || job.id !== started.jobId) throw new Error('batchDownload.transfer')
                if (job.state === 'ready') break
                if (['failed', 'restricted', 'cancelled'].includes(String(job.state))) throw Object.assign(new Error(typeof job.error === 'string' ? job.error : 'documentNetwork'), { retryAfter: job.retryAfter })
                if (job.state !== 'downloading' || !Number.isSafeInteger(job.received) || Number(job.received) < 0 || Number(job.received) > MAX_DOCUMENT_BYTES) throw new Error('batchDownload.transfer')
                options.progress({ ...progress, bytes: progress.bytes + Number(job.received), failures: failed.length })
                await delay(750, signal)
              }
              const saved = await transferUNITBVDocument(transfer, { owner, identity: { courseUrl: plan.courseUrl, resourceUrl: item.resourceUrl, sectionId: item.sectionId }, cancelled: () => signal.aborted })
              documentIds.push(saved.document.id); progress.downloaded++; progress.bytes += saved.received
              if (!saved.acknowledged) throw new Error('unitbvDownload.acknowledgement')
              break
            } catch (error) {
              if (signal.aborted) throw error
              const retryAfter = error instanceof Error && error.message === 'documentTemporary' ? Number((error as Error & { retryAfter?: unknown }).retryAfter) : 2
              if (!attempt && error instanceof Error && ['documentNetwork', 'documentTimeout', 'documentTemporary'].includes(error.message) && Number.isFinite(retryAfter) && retryAfter >= 2 && retryAfter <= 60) {
                progress.stage = 'backoff'; emit(); await delay(retryAfter * 1000, signal); progress.stage = 'downloading'; emit(); continue
              }
              throw error
            }
          }
        } catch (error) {
          if (signal.aborted) throw error
          failed.push({ ...item, error: batchFailure(error) })
          // Protocol/storage failures stop the batch; file-specific access/content failures remain individually reported.
          if (error instanceof Error && /^(?:batchDownload\.|unitbvDownload\.)/.test(error.message)) {
            index++; progress.completed++; throw error
          }
        }
        progress.completed++; emit()
        if (index + 1 < queue.length) await delay(500, signal)
      }
      await requestExtensionBatch(transfer, 'batchFinish'); finished = true
    }
  } catch (error) {
    cancelled = signal.aborted || error instanceof Error && error.message === 'batchDownload.errors.batchCancelled'
    const message = cancelled ? 'batchDownload.errors.batchCancelled' : batchFailure(error)
    if (!queue.length && !cancelled) throw error
    // Do not silently omit files which were not attempted after cancellation or a fatal transfer failure.
    for (const item of queue.slice(index)) if (!failed.some(value => value.resourceUrl === item.resourceUrl)) failed.push({ ...item, error: message })
  } finally {
    signal.removeEventListener('abort', cancelBound)
    if (transfer?.code && !finished) await requestExtensionBatch(transfer, 'batchCancel').catch(() => {})
  }
  progress.stage = cancelled ? 'cancelled' : 'finished'; progress.failures = failed.length; emit()
  return { ...progress, failed, documentIds: [...new Set(documentIds)], cancelled }
}

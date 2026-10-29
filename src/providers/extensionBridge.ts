import { syncAllSummary } from '../../extension/sync-all-contract.js'
import { BrowserImportError, validateBrowserCourses } from '../data/browserCourseImport'
import { safeReason, safeField } from '../../extension/validation.js'

interface Runtime {
  lastError?: { message?: string }
  sendMessage: (id: string, message: unknown, callback: (response: unknown) => void) => void
}
export interface ExtensionTransfer { extension: string; code: string; kind?: 'document' | 'batch' }
export function readExtensionTransfer(hash: string): ExtensionTransfer | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const extension = params.get('extension') || '', code = params.get('transfer') || ''
  return /^[a-p]{32}$/.test(extension) && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(code) ? { extension, code, ...(params.get('document') === '1' ? { kind: 'document' as const } : {}) } : null
}
/** Native Chrome external messaging. No window.postMessage, fetch or HTTP write endpoint. */
async function send(transfer: ExtensionTransfer, message: { type: string; [key: string]: unknown }) {
  const runtime = (window as Window & { chrome?: { runtime?: Runtime } }).chrome?.runtime
  if (!['http://localhost:5173', 'http://127.0.0.1:5173'].includes(window.location.origin) || !runtime?.sendMessage) {
    throw new BrowserImportError('extensionImport.unavailable')
  }
  const response = await new Promise<unknown>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new BrowserImportError('extensionImport.unavailable')), 8000)
    try {
      runtime.sendMessage(transfer.extension, { ...message, code: transfer.code }, result => {
        window.clearTimeout(timer)
        if (runtime.lastError) reject(new BrowserImportError('extensionImport.unavailable'))
        else resolve(result)
      })
    } catch { window.clearTimeout(timer); reject(new BrowserImportError('extensionImport.unavailable')) }
  })
  if (!response || typeof response !== 'object' || !('ok' in response) || typeof response.ok !== 'boolean') {
    throw new BrowserImportError('extensionImport.invalidResponse', 'response_schema')
  }
  if (response.ok !== true) {
    if (transfer.kind === 'batch') {
      const code = 'error' in response && typeof response.error === 'string' ? response.error : ''
      const allowed = ['batchBusy', 'batchExpired', 'batchInvalid', 'batchNoTab', 'batchLimit', 'batchCancelled', 'documentBusy', 'documentExpired', 'documentStorage']
      throw new Error(allowed.includes(code) ? 'batchDownload.errors.' + code : 'batchDownload.transfer')
    }
    if (transfer.kind === 'document') throw new Error('unitbvDownload.transfer')
    if ('error' in response && response.error === 'invalidResponseSchema' && 'diagnostics' in response && response.diagnostics && typeof response.diagnostics === 'object') {
      const diagnostic = response.diagnostics as { reason?: unknown; field?: unknown }
      throw new BrowserImportError('extensionImport.invalidResponse', safeReason(diagnostic.reason), safeField(diagnostic.field))
    }
    throw new BrowserImportError('extensionImport.transferError')
  }
  return response as Record<string, unknown> & { ok: boolean }
}
export async function requestExtensionCourseReview(transfer: ExtensionTransfer, type: 'review' | 'confirm') {
  const response = await send(transfer, { type })
  if (!('courses' in response)) throw new BrowserImportError('extensionImport.invalidResponse', 'course_list')
  const courses = validateBrowserCourses(response.courses)
  try {
    const summary = response.syncAll === undefined ? null : syncAllSummary(response.syncAll)
    if (summary && (summary.successful !== courses.length || courses.some(course => !Array.isArray(course.sections)) || summary.failures.some(failure => courses.some(course => course.url === failure.url)))) throw new Error('syncAllTransfer')
    if (summary?.folders?.failures.some(folder => !courses.some(course => course.url === folder.courseUrl && course.sections?.some(section => section.activities.some(activity => activity.type === 'folder' && activity.url === folder.folderUrl))))) throw new Error('syncAllTransfer')
    return { courses, syncAll: summary }
  } catch { throw new BrowserImportError('extensionImport.invalidResponse', 'response_schema') }
}
export async function requestExtensionCourses(transfer: ExtensionTransfer, type: 'review' | 'confirm') {
  return (await requestExtensionCourseReview(transfer, type)).courses
}
export async function reportExtensionImport(transfer: ExtensionTransfer, state: 'success' | 'failed') {
  await send(transfer, { type: 'result', state })
}
export async function requestExtensionDocument(transfer: ExtensionTransfer, type: 'documentReview' | 'documentAuthorize' | 'documentChunk' | 'documentComplete' | 'documentCancelTransfer', values: { offset?: number; sha256?: string } = {}) {
  return send(transfer, { type, ...values })
}

export const PAIRED_EXTENSION_KEY = 'academic-hub-confirmed-extension-v1'
/** Remember an extension only after a confirmed, successful existing import. No credentials/capabilities persist. */
export function rememberExtension(extension: string) {
  if (/^[a-p]{32}$/.test(extension)) try { localStorage.setItem(PAIRED_EXTENSION_KEY, extension) } catch { /* Pairing can be retried. */ }
}
export function pairedExtension() {
  try { const value = localStorage.getItem(PAIRED_EXTENSION_KEY); return value && /^[a-p]{32}$/.test(value) ? value : null } catch { return null }
}
export async function requestExtensionBatch(transfer: ExtensionTransfer, type: 'batchPropose' | 'batchStatus' | 'batchNext' | 'batchCancel' | 'batchFinish', values: Record<string, unknown> = {}) {
  return send({ ...transfer, kind: 'batch' }, { type, ...values })
}

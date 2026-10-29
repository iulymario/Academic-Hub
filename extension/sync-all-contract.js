import { activityLink } from './resource-schema.js'
import { courseIdentity } from './validation.js'
export const SYNC_ALL_ERRORS = ['folderPartial', 'folderEmpty', 'folderUnsupported', 'folderLimit', 'syncAllStorage', 'syncAllLimit', 'syncAllOverview', 'syncAllUnsupported', 'syncAllNoCourses', 'syncAllBusy', 'syncAllTimeout', 'syncAllRestricted', 'syncAllParse', 'syncAllCancelled', 'syncAllExpired', 'syncAllTransfer']
export const syncAllError = error => SYNC_ALL_ERRORS.includes(error?.message) ? error.message : 'syncAllUnsupported'
export function syncAllSummary(value) {
  const count = key => Number.isSafeInteger(value?.[key]) && value[key] >= 0 && value[key] <= 100000
  if (!value || !['completed', 'cancelled', 'interrupted'].includes(value.state) || !['discovered', 'processed', 'successful', 'failed', 'skippedCards', 'skippedActivities'].every(count) || value.discovered > 200 || value.processed !== value.successful + value.failed || value.processed > value.discovered || !Array.isArray(value.failures) || value.failures.length !== value.failed) throw new Error('syncAllTransfer')
  const urls = new Set()
  const failures = value.failures.map(item => {
    const url = courseIdentity(item.url).url
    if (urls.has(url) || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500 || !SYNC_ALL_ERRORS.includes(item.error)) throw new Error('syncAllTransfer')
    urls.add(url); return { url, title: item.title, error: item.error }
  })
  let folders
  if (value.folders !== undefined) {
    const f = value.folders
    if (!f || !['discovered', 'processed', 'successful', 'failed'].every(key => Number.isSafeInteger(f[key]) && f[key] >= 0 && f[key] <= 100000) || f.processed !== f.successful + f.failed || f.processed > f.discovered || !Array.isArray(f.failures) || f.failures.length !== f.failed) throw new Error('syncAllTransfer')
    const seen = new Set()
    folders = { discovered: f.discovered, processed: f.processed, successful: f.successful, failed: f.failed, failures: f.failures.map(item => {
      const link = activityLink(item.folderUrl), courseUrl = courseIdentity(item.courseUrl).url
      if (link.module !== 'folder' || seen.has(courseUrl + link.url) || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500 || !SYNC_ALL_ERRORS.includes(item.error)) throw new Error('syncAllTransfer')
      seen.add(courseUrl + link.url); return { courseUrl, folderUrl: link.url, title: item.title, error: item.error }
    }) }
  }
  return { ...(folders?.discovered ? { folders } : {}), state: value.state, discovered: value.discovered, processed: value.processed, successful: value.successful, failed: value.failed, skippedCards: value.skippedCards, skippedActivities: value.skippedActivities, failures }
}

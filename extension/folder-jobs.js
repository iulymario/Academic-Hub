import { normalizeCourses, TRANSFER_TTL } from './protocol.js'
import { activityLink } from './resource-schema.js'
import { inspectFolderPage } from './folder-page.js'

/** Reuses the detected-course packet and existing reviewed import; no new endpoint. */
export async function folderInternal(message) {
  const { detected, documentJob, batchJob } = await chrome.storage.session.get(['detected', 'documentJob', 'batchJob'])
  if (['downloading', 'ready'].includes(documentJob?.state) || ['pending', 'approved'].includes(batchJob?.state)) throw new Error('documentBusy')
  if (!detected || Date.now() - detected.at >= TRANSFER_TTL) throw new Error('folderContext')
  const courses = normalizeCourses(detected.courses)
  if (message.type === 'folderOpen') {
    const course = courses.find(value => value.url === message.courseUrl)
    const folder = course?.sections?.flatMap(section => section.activities).find(activity => activity.type === 'folder' && activity.url === message.folderUrl)
    if (!folder || activityLink(folder.url).module !== 'folder') throw new Error('folderContext')
    await chrome.tabs.create({ url: folder.url, active: true })
    return { opened: true }
  }
  if (message.type !== 'folderInspect') throw new Error('folderUnsupported')
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  let url
  try { const link = activityLink(tab?.url); if (link.module !== 'folder') throw new Error(); url = link.url } catch { throw new Error('folderUnsupported') }
  const matches = courses.flatMap(course => (course.sections || []).flatMap(section => section.activities.filter(activity => activity.type === 'folder' && activity.url === url).map(folder => ({ course, section, folder }))))
  if (matches.length !== 1) throw new Error('folderContext')
  const { course } = matches[0]
  const result = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: inspectFolderPage, args: [url] }))?.[0]?.result
  if (['folderEmpty', 'folderUnsupported', 'folderLimit'].includes(result?.error)) throw new Error(result.error)
  if (!Array.isArray(result?.files) || !result.files.length || result.files.some(file => file.parentFolderUrl !== url || file.type !== 'file')) throw new Error('folderUnsupported')
  const updated = [mergeFolderCapture(course, url, result)]
  const packet = { courses: updated, at: Date.now(), skipped: result.skipped || 0 }
  await chrome.storage.session.set({ detected: packet })
  await chrome.storage.session.remove(['transfer', 'receipt'])
  console.info('[Academic Hub folder inspection]', { courseId: new URL(course.url).searchParams.get('id'), files: result.files.length, skipped: packet.skipped })
  return packet
}

/** Shared manual/unified folder merge. Absence in a visible tree never implies deletion. */
export function mergeFolderCapture(input, folderUrl, result) {
  const course = normalizeCourses([input])[0]
  const section = course.sections?.find(value => value.activities.some(activity => activity.type === 'folder' && activity.url === folderUrl))
  if (!section || !Array.isArray(result?.files) || !result.files.length || result.files.some(file => file.type !== 'file' || file.parentFolderUrl !== folderUrl)) throw new Error('syncAllParse')
  const records = new Map(section.activities.map(activity => [activity.url, activity]))
  for (const file of result.files) records.set(file.url, file)
  return normalizeCourses([{ ...course, sections: course.sections.map(value => value.id === section.id ? { ...section, activities: [...records.values()] } : value) }])[0]
}

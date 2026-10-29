import { fail } from './validation.js'
export function activityLink(value) {
  let url
  try { url = new URL(value) } catch { fail('activity_url') }
  if (url.origin !== 'https://elearning.unitbv.ro' || url.username || url.password) fail('activity_url')
  const module = url.pathname.match(/^\/mod\/(resource|folder|forum|assign|url|quiz|page)\/view\.php$/)?.[1], ids = url.searchParams.getAll('id')
  if (module && ids.length === 1 && /^[1-9]\d{0,11}$/.test(ids[0])) return { url: `${url.origin}${url.pathname}?id=${ids[0]}`, module }
  if (url.pathname === '/pluginfile.php' && url.searchParams.getAll('file').length === 1 && /^\/\d+\/(?:mod_resource|mod_folder)\/content\/\d+\/.+/.test(url.searchParams.get('file'))) {
    return { url: `${url.origin}${url.pathname}?${new URLSearchParams({ file: url.searchParams.get('file') })}`, module: 'resource' }
  }
  if (/^\/pluginfile\.php\/\d+\/(?:mod_resource|mod_folder)\//.test(url.pathname)) return { url: `${url.origin}${url.pathname}`, module: 'resource' }
  fail('activity_url')
}
/** Only observed file paths in Moodle's folder content area; never folder/download.php. */
export function folderFileLink(value) {
  const link = activityLink(value)
  const parsed = new URL(link.url), path = parsed.pathname === '/pluginfile.php' ? parsed.searchParams.get('file') : parsed.pathname.replace(/^\/pluginfile\.php/, '')
  if (!/^\/\d+\/mod_folder\/content\/\d+\/.+/.test(path || '')) fail('activity_url')
  let decoded
  try { decoded = decodeURIComponent(path) } catch { fail('activity_url') }
  if (decoded.split('/').some(part => part === '.' || part === '..') || /[\\\u0000-\u001f\u007f]/.test(decoded)) fail('activity_url')
  return link.url
}
export function normalizeSections(input) {
  if (!Array.isArray(input) || input.length > 100) fail('section_list', 'courses.sections')
  const sections = new Map(), activities = new Set()
  const folders = new Set(input.flatMap(section => Array.isArray(section?.activities) ? section.activities : []).filter(item => item?.type === 'folder').map(item => {
    try { const link = activityLink(item.url); return link.module === 'folder' ? link.url : null } catch { return null }
  }).filter(Boolean))
  for (const [index, value] of input.entries()) {
    const field = `courses.sections[${index}]`
    if (!value || typeof value.id !== 'string' || !/^(?:id:\d+|number:\d+|name:.+)$/.test(value.id) || value.id.length > 510) fail('section_id', `${field}.id`)
    if (typeof value.title !== 'string' || !value.title.trim() || value.title.length > 500) fail('section_title', `${field}.title`)
    if (!Number.isSafeInteger(value.position) || value.position < 0 || value.position > 1000) fail('section_order', `${field}.position`)
    if (!Array.isArray(value.activities)) fail('activity_list', `${field}.activities`)
    const records = []
    for (const [activityIndex, item] of value.activities.entries()) {
      const path = `${field}.activities[${activityIndex}]`
      if (!item || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500) fail('activity_title', `${path}.title`)
      if (typeof item.url !== 'string' || item.url.length > 2048) fail('activity_url', `${path}.url`)
      let link
      try { link = activityLink(item.url) } catch { fail('activity_url', `${path}.url`) }
      const allowed = { resource: ['file'], folder: ['folder'], forum: ['announcement', 'forum'], assign: ['assignment'], url: ['link'], quiz: ['quiz'], page: ['page'] }[link.module]
      if (!allowed.includes(item.type)) fail('activity_type', `${path}.type`)
      if (item.extension !== undefined && (item.type !== 'file' || typeof item.extension !== 'string' || !/^[a-z0-9]{1,10}$/i.test(item.extension))) fail('activity_extension', `${path}.extension`)
      if (item.deadlineText !== undefined && (typeof item.deadlineText !== 'string' || !item.deadlineText.trim() || item.deadlineText.length > 300)) fail('activity_deadline', `${path}.deadlineText`)
      if (item.type === 'page' && (item.deadlineText !== undefined || (item.moodleId !== undefined && item.moodleId !== Number(new URL(link.url).searchParams.get('id'))))) fail('activity_type', `${path}.type`)
      let parentFolderUrl
      if (item.parentFolderUrl !== undefined) {
        try {
          parentFolderUrl = activityLink(item.parentFolderUrl).url
          if (item.type !== 'file' || !folders.has(parentFolderUrl)) throw new Error()
          folderFileLink(link.url)
        } catch { fail('activity_url', `${path}.url`) }
      }
      // Legacy metadata-only folder file links are retained, but are not downloadable until
      // their parent relationship is observed by explicit folder inspection.
      if (activities.has(link.url)) continue
      activities.add(link.url)
      if (activities.size > 1000) fail('activity_limit', `${field}.activities`)
      records.push({ title: item.title.trim(), type: item.type, url: link.url, ...(item.type === 'page' ? { moodleId: Number(new URL(link.url).searchParams.get('id')) } : {}), ...(parentFolderUrl ? { parentFolderUrl } : {}), ...(item.extension ? { extension: item.extension.toLowerCase() } : {}), ...(item.deadlineText ? { deadlineText: item.deadlineText.trim() } : {}) })
    }
    if (sections.has(value.id)) fail('duplicate_section', `${field}.id`)
    sections.set(value.id, { id: value.id, title: value.title.trim(), position: value.position, activities: records })
  }
  return [...sections.values()].sort((a, b) => a.position - b.position)
}

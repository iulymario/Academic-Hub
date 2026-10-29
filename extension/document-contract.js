import { courseIdentity } from './validation.js'
import { activityLink, folderFileLink } from './resource-schema.js'
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024
export const DOCUMENT_CHUNK_BYTES = 192 * 1024
export function documentName(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('documentName')
  let name = value.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^[. ]+|[. ]+$/g, '')
  if (!name) throw new Error('documentName')
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) name = `_${name}`
  if (new TextEncoder().encode(name).length > 180) throw new Error('documentName')
  return name
}
export function fileResource(value) {
  if (!value || !['file', 'resource'].includes(value.type)) throw new Error('documentUnsupported')
  let link
  try { link = activityLink(value.url) } catch { throw new Error('documentUnsupported') }
  if (value.parentFolderUrl !== undefined) {
    try {
      if (activityLink(value.parentFolderUrl).module !== 'folder') throw new Error()
      return folderFileLink(link.url)
    } catch { throw new Error('documentUnsupported') }
  }
  if (link.url.startsWith('https://elearning.unitbv.ro/pluginfile.php?')) {
    const path = new URL(link.url).searchParams.get('file')
    if (!/^\/\d+\/mod_resource\/content\/\d+\/.+/.test(path || '')) throw new Error('documentUnsupported')
    return link.url
  }
  if (link.module !== 'resource' || (link.url.includes('/pluginfile.php/') && !/^https:\/\/elearning\.unitbv\.ro\/pluginfile\.php\/\d+\/mod_resource\/content\//.test(link.url))) throw new Error('documentUnsupported')
  return link.url
}
export function documentManifest(value) {
  if (!value || typeof value !== 'object') throw new Error('documentInvalid')
  let course, resourceUrl
  try { course = courseIdentity(value.courseUrl); resourceUrl = fileResource({ type: 'file', url: value.resourceUrl, ...(value.parentFolderUrl ? { parentFolderUrl: value.parentFolderUrl } : {}) }) } catch { throw new Error('documentInvalid') }
  if (value.courseId !== course.id || typeof value.name !== 'string' || documentName(value.name) !== value.name ||
      typeof value.mime !== 'string' || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(value.mime) ||
      ['text/html', 'application/xhtml+xml'].includes(value.mime.toLowerCase()) || !Number.isSafeInteger(value.size) || value.size <= 0 || value.size > MAX_DOCUMENT_BYTES ||
      typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256) ||
      typeof value.sectionId !== 'string' || !/^(?:id:\d+|number:\d+|name:.+)$/.test(value.sectionId) || value.sectionId.length > 510 || typeof value.sectionTitle !== 'string' || !value.sectionTitle.trim() || value.sectionTitle.length > 500) throw new Error('documentInvalid')
  return { courseId: course.id, courseUrl: course.url, resourceUrl, ...(value.parentFolderUrl ? { parentFolderUrl: activityLink(value.parentFolderUrl).url } : {}), name: value.name, mime: value.mime, size: value.size, sha256: value.sha256,
    sectionId: value.sectionId, sectionTitle: value.sectionTitle }
}
export function decodeChunk(value, maximum = DOCUMENT_CHUNK_BYTES) {
  if (typeof value !== 'string' || value.length > Math.ceil(maximum / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('documentInvalid')
  const binary = atob(value)
  if (binary.length > maximum) throw new Error('documentInvalid')
  return Uint8Array.from(binary, character => character.charCodeAt(0))
}

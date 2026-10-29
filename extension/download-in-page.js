/** Serialized by chrome.scripting: this function must have no module-scope dependencies. */
export async function downloadInPage(request) {
  const MAX = 20 * 1024 * 1024, controller = new AbortController()
  const job = { id: request.jobId, controller, received: 0, total: null, stage: 'resolving' }
  if (globalThis.__academicHubDocumentJob) return { error: 'documentBusy' }
  globalThis.__academicHubDocumentJob = job
  let timedOut = false, retryAfter = 2
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, 25000)
  const fail = code => { throw new Error(code) }
  const direct = value => {
    const url = new URL(value, location.origin)
    if (url.origin !== 'https://elearning.unitbv.ro' || url.username || url.password) fail('documentRestricted')
    const queryFile = url.pathname === '/pluginfile.php' && url.searchParams.getAll('file').length === 1 ? url.searchParams.get('file') : null
    const path = queryFile || url.pathname.replace(/^\/pluginfile\.php/, '')
    if ((!queryFile && !url.pathname.startsWith('/pluginfile.php/')) || !(request.parentFolderUrl ? /^\/\d+\/mod_folder\/content\/\d+\/.+/.test(path) : /^\/\d+\/mod_resource\/content\/\d+\/.+/.test(path))) fail('documentRestricted')
    const decoded = decodeURIComponent(path)
    if (decoded.split('/').some(part => part === '.' || part === '..') || /[\\\u0000-\u001f\u007f]/.test(decoded)) fail('documentRestricted')
    return queryFile ? `${url.origin}${url.pathname}?${new URLSearchParams({ file: queryFile })}` : `${url.origin}${url.pathname}`
  }
  async function receive(url, limit, htmlLimit = limit) {
    let response
    try { response = await fetch(url, { credentials: 'same-origin', mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal }) }
    catch { fail(controller.signal.aborted ? (timedOut ? 'documentTimeout' : 'documentCancelled') : 'documentNetwork') }
    if ([401, 403].includes(response.status)) fail('documentRestricted')
    if ([429, 502, 503, 504].includes(response.status)) {
      const value = response.headers.get('retry-after')
      const seconds = value && /^\d+$/.test(value) ? Number(value) : value ? Math.ceil((Date.parse(value) - Date.now()) / 1000) : 2
      retryAfter = Number.isFinite(seconds) ? Math.max(2, Math.min(3600, seconds)) : 2
      fail('documentTemporary')
    }
    if (!response.ok) fail(response.status >= 300 && response.status < 400 ? 'documentRestricted' : 'documentHttp')
    if (response.redirected || response.url !== url) fail('documentRestricted')
    if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'text/html') limit = Math.min(limit, htmlLimit)
    const length = Number(response.headers.get('content-length')) || null
    if (length && length > limit) fail('documentTooLarge')
    job.total = length; job.received = 0
    const reader = response.body?.getReader()
    if (!reader) fail('documentNetwork')
    const chunks = []
    try {
      while (true) {
        if (controller.signal.aborted) fail(timedOut ? 'documentTimeout' : 'documentCancelled')
        const { value, done } = await reader.read()
        if (done) break
        job.received += value.length
        if (job.received > limit) { await reader.cancel(); fail('documentTooLarge') }
        chunks.push(value)
      }
    } catch (error) { if (error.message === 'documentTooLarge') throw error; fail(controller.signal.aborted ? (timedOut ? 'documentTimeout' : 'documentCancelled') : 'documentNetwork') }
    if (length && !response.headers.get('content-encoding') && job.received !== length) fail('documentNetwork')
    const bytes = new Uint8Array(job.received)
    let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
    return { response, bytes }
  }
  try {
    const current = new URL(location.href)
    let parent
    if (request.parentFolderUrl) {
      parent = new URL(request.parentFolderUrl)
      if (parent.origin !== 'https://elearning.unitbv.ro' || parent.username || parent.password || parent.pathname !== '/mod/folder/view.php' || parent.searchParams.getAll('id').length !== 1 || !/^[1-9]\d{0,11}$/.test(parent.searchParams.get('id') || '')) fail('documentRestricted')
    }
    const onCourse = current.pathname === '/course/view.php' && current.searchParams.getAll('id').length === 1 && current.searchParams.get('id') === request.courseId
    const onFolder = parent && current.pathname === parent.pathname && current.searchParams.getAll('id').length === 1 && current.searchParams.get('id') === parent.searchParams.get('id')
    if (current.origin !== 'https://elearning.unitbv.ro' || current.username || current.password || !/^[1-9]\d{0,11}$/.test(request.courseId) || (!onCourse && !onFolder)) fail('documentRestricted')
    const resource = new URL(request.resourceUrl)
    if (resource.origin !== location.origin || resource.username || resource.password) fail('documentRestricted')
    let fileUrl, resolvedFile
    if (resource.pathname === '/mod/resource/view.php' && /^[1-9]\d{0,11}$/.test(resource.searchParams.get('id') || '')) {
      // Moodle's documented forceview option suppresses display redirects, never login/capability checks.
      resource.searchParams.set('forceview', '1'); resource.searchParams.set('redirect', '0')
      const landing = await receive(resource.href, MAX, 2 * 1024 * 1024)
      const mime = landing.response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
      if (mime !== 'text/html') {
        // Some authorized resource handlers return the attachment directly. Require its real filename.
        if (!/filename\*?\s*=/i.test(landing.response.headers.get('content-disposition') || '')) fail('documentName')
        fileUrl = resource.href; resolvedFile = landing
      } else {
        const html = new TextDecoder().decode(landing.bytes).replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
        if (/<form\b[^>]*(?:action=["'][^"']*\/login\/|id=["']login)/i.test(html) || /(?:class=["'][^"']*errorbox|data-download-allowed=["']false|controlslist=["'][^"']*nodownload)/i.test(html)) fail('documentRestricted')
        const links = new Set()
        // Extract only explicit resource-file anchors. No HTML execution, embedded-viewer traversal, form reading or URL synthesis.
        for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi)) {
          const raw = match[2].replace(/&amp;/gi, '&').replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_, hex, decimal) => String.fromCodePoint(parseInt(hex || decimal, hex ? 16 : 10)))
          try { links.add(direct(raw)) } catch { /* Not a supported file link. */ }
        }
        if (links.size !== 1) fail('documentUnsupported')
        fileUrl = [...links][0]
      }
    } else fileUrl = direct(request.resourceUrl)
    job.stage = 'receiving'
    const { response, bytes } = resolvedFile || await receive(fileUrl, MAX)
    if (!bytes.length) fail('documentContent')
    const mime = (response.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase()
    const prefix = new TextDecoder().decode(bytes.subarray(0, 1024)).trimStart()
    if (['text/html', 'application/xhtml+xml'].includes(mime) || /^(?:<!doctype\s+html|<html\b|<head\b|<body\b|<form\b|<(?:error|exception)\b|<div\b[^>]*class=["'][^"']*errorbox|<\?xml[^>]*>\s*<(?:error|exception))/i.test(prefix)) fail('documentContent')
    if (bytes.length <= 1024 * 1024 && /^\s*\{/.test(prefix)) {
      let value
      try { value = JSON.parse(new TextDecoder().decode(bytes)) } catch { /* Not a JSON error envelope. */ }
      if (value && typeof value === 'object' && !Array.isArray(value) && (typeof value.exception === 'string' || typeof value.errorcode === 'string' || typeof value.error === 'string')) fail('documentContent')
    }
    const disposition = response.headers.get('content-disposition') || ''
    const encoded = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1]
    let name
    try { name = encoded ? decodeURIComponent(encoded.trim()) : disposition.match(/filename\s*=\s*"([^"]+)"/i)?.[1] || disposition.match(/filename\s*=\s*([^;]+)/i)?.[1]?.trim() || (!resolvedFile ? decodeURIComponent((new URL(fileUrl).pathname === '/pluginfile.php' ? new URL(fileUrl).searchParams.get('file') : new URL(fileUrl).pathname).split('/').pop()) : undefined) }
    catch { fail('documentName') }
    if (!name || !name.trim()) fail('documentName')
    name = name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^[. ]+|[. ]+$/g, '')
    if (!name) fail('documentName')
    if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) name = `_${name}`
    if (new TextEncoder().encode(name).length > 180) fail('documentName')
    const ext = name.split('.').pop()?.toLowerCase()
    const starts = signature => signature.every((value, index) => bytes[index] === value)
    const zip = starts([80, 75, 3, 4]) || starts([80, 75, 5, 6]), ole = starts([208, 207, 17, 224, 161, 177, 26, 225])
    if ((ext === 'pdf' || mime === 'application/pdf') && !starts([37, 80, 68, 70, 45])) fail('documentContent')
    if (['docx', 'pptx', 'xlsx', 'odt', 'ods', 'odp', 'zip'].includes(ext) && !zip) fail('documentContent')
    if (['doc', 'ppt', 'xls'].includes(ext) && !ole) fail('documentContent')
    if (ext === 'png' && !starts([137, 80, 78, 71, 13, 10, 26, 10])) fail('documentContent')
    if (['jpg', 'jpeg'].includes(ext) && !starts([255, 216, 255])) fail('documentContent')
    const known = {
      doc: ['application/msword', 'application/x-ole-storage'],
      ppt: ['application/vnd.ms-powerpoint', 'application/x-ole-storage'],
      xls: ['application/vnd.ms-excel', 'application/x-ole-storage'],
      docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
      pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'],
      xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
      odt: ['application/vnd.oasis.opendocument.text', 'application/zip'], zip: ['application/zip', 'application/x-zip-compressed'],
      pdf: ['application/pdf'], txt: ['text/plain'], csv: ['text/csv', 'text/plain', 'application/csv'], png: ['image/png'], jpg: ['image/jpeg'], jpeg: ['image/jpeg'] }
    if (known[ext] && mime !== 'application/octet-stream' && !known[ext].includes(mime)) fail('documentContent')
    if (controller.signal.aborted) fail(timedOut ? 'documentTimeout' : 'documentCancelled')
    job.stage = 'verifying'
    const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('')
    let binary = ''; for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384))
    return { name, mime, size: bytes.length, sha256, base64: btoa(binary) }
  } catch (error) { return { error: /^document[A-Z]/.test(error?.message) ? error.message : 'documentNetwork', ...(error?.message === 'documentTemporary' ? { retryAfter } : {}) } }
  finally { controller.abort(); clearTimeout(timer); if (globalThis.__academicHubDocumentJob?.id === request.jobId) delete globalThis.__academicHubDocumentJob }
}

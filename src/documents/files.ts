export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024
export const MAX_ZIP_BYTES = 250 * 1024 * 1024
export const allowedTypes: Record<string, string> = {
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain', csv: 'text/csv',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', avif: 'image/avif',
}
export const acceptedFiles = Object.keys(allowedTypes).map(extension => `.${extension}`).join(',')
export const extensionOf = (name: string) => name.split('.').pop()?.toLowerCase() || ''
export const previewKind = (name: string) => {
  const extension = extensionOf(name)
  return extension === 'pdf' ? 'pdf' : ['txt', 'csv'].includes(extension) ? 'text' : allowedTypes[extension]?.startsWith('image/') ? 'image' : 'none'
}

export function safeFilename(value: string, fallback = 'document'): string {
  let name = value.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/^[. ]+/, '').replace(/[. ]+$/, '')
  if (!name) name = fallback
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) name = `_${name}`
  if (new TextEncoder().encode(name).length > 180) {
    const dot = name.lastIndexOf('.')
    const extension = dot > 0 && name.length - dot < 12 ? name.slice(dot) : ''
    let stem = Array.from(extension ? name.slice(0, dot) : name)
    while (new TextEncoder().encode(stem.join('') + extension).length > 180) stem = stem.slice(0, -1)
    name = stem.join('') + extension
  }
  return name
}

export function uniqueFilename(name: string, used: Set<string>): string {
  const key = (value: string) => value.normalize('NFKC').toLowerCase()
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let candidate = name, index = 2
  while (used.has(key(candidate))) candidate = `${stem} (${index++})${extension}`
  used.add(key(candidate))
  return candidate
}

export function blobBytes(blob: Blob): Promise<ArrayBuffer> {
  if (blob.arrayBuffer) return blob.arrayBuffer()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.readAsArrayBuffer(blob)
  })
}

/** Initiate a browser download; browsers do not expose whether the user saved it. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeFilename(name)
  document.body.append(anchor)
  try { anchor.click() }
  finally { anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60_000) }
}

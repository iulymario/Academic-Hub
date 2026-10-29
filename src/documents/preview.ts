import { blobBytes, extensionOf } from './files'
import type { CourseDocument } from '../types/documents'

const rasterTypes: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' }
export const TEXT_PREVIEW_LIMIT = 1024 * 1024
/** Explicit formats only. HTML/SVG/Office never enter a browser document/HTML renderer. */
export function previewFormat(name: string, mime: string) {
  const extension = extensionOf(name), type = mime.split(';')[0].trim().toLowerCase()
  const generic = !type || type === 'application/octet-stream'
  if (extension === 'pdf' && (generic || type === 'application/pdf')) return { kind: 'pdf' as const, mime: 'application/pdf' }
  if (['txt', 'csv'].includes(extension) && (generic || ['text/plain', 'text/csv', 'application/csv', 'application/vnd.ms-excel'].includes(type))) return { kind: 'text' as const, mime: 'text/plain' }
  if (rasterTypes[extension] && (generic || type === rasterTypes[extension])) return { kind: 'image' as const, mime: rasterTypes[extension] }
  return { kind: 'none' as const, mime: type }
}
export async function validatePreviewBytes(blob: Blob, doc: CourseDocument) {
  const format = previewFormat(doc.name, doc.mime), bytes = new Uint8Array(await blobBytes(blob.slice(0, 32)))
  const starts = (signature: number[], offset = 0) => signature.every((value, index) => bytes[index + offset] === value)
  const ascii = (value: string, offset = 0) => starts([...value].map(character => character.charCodeAt(0)), offset)
  if (format.kind === 'pdf' && !ascii('%PDF-')) throw new Error('viewer.invalidContent')
  if (format.kind === 'image') {
    const valid = { 'image/png': starts([137, 80, 78, 71, 13, 10, 26, 10]), 'image/jpeg': starts([255, 216, 255]),
      'image/gif': ascii('GIF87a') || ascii('GIF89a'), 'image/webp': ascii('RIFF') && ascii('WEBP', 8),
      'image/bmp': ascii('BM'), 'image/avif': ascii('ftyp', 4) && [8, 16, 20, 24, 28].some(offset => ascii('avif', offset) || ascii('avis', offset)) }[format.mime]
    if (!valid) throw new Error('viewer.invalidContent')
  }
  return format
}
export function decodePreviewText(bytes: ArrayBuffer) {
  const value = new Uint8Array(bytes)
  const encoding = value[0] === 255 && value[1] === 254 ? 'utf-16le' : value[0] === 254 && value[1] === 255 ? 'utf-16be' : 'utf-8'
  return new TextDecoder(encoding).decode(value)
}

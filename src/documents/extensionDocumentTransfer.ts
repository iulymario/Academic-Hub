import { getWorkspace } from '../data/workspace'
import { requestExtensionDocument } from '../providers/extensionBridge'
import type { ExtensionTransfer } from '../providers/extensionBridge'
import { documentManifest, saveUNITBVDocument } from './unitbvDocuments'
import type { DownloadManifest } from './unitbvDocuments'
import { decodeChunk } from '../../extension/document-contract.js'

/** Shared individual/batch receiver: confirmed chunks, exact identity, digest, atomic save, acknowledgement. */
export async function transferUNITBVDocument(transfer: ExtensionTransfer, options: {
  owner?: string
  expected?: DownloadManifest
  identity?: { courseUrl: string; resourceUrl: string; sectionId: string }
  cancelled?: () => boolean
  progress?: (received: number, total: number) => void
  committing?: () => void
} = {}) {
  const owner = options.owner || getWorkspace()
  const check = () => { if (options.cancelled?.()) throw new Error('unitbvDownload.cancelled') }
  check()
  const authorized = await requestExtensionDocument(transfer, 'documentAuthorize')
  check()
  const manifest = documentManifest(authorized.manifest)
  if (options.expected && JSON.stringify(manifest) !== JSON.stringify(options.expected)) throw new Error('unitbvDownload.invalid')
  if (options.identity && (manifest.courseUrl !== options.identity.courseUrl || manifest.resourceUrl !== options.identity.resourceUrl || manifest.sectionId !== options.identity.sectionId)) throw new Error('unitbvDownload.invalid')
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  while (offset < manifest.size) {
    check()
    const response = await requestExtensionDocument(transfer, 'documentChunk', { offset })
    check()
    const bytes = decodeChunk(response.base64)
    if (!bytes.length || response.offset !== offset || response.nextOffset !== offset + bytes.length || offset + bytes.length > manifest.size) throw new Error('unitbvDownload.invalid')
    chunks.push(bytes); offset += bytes.length; options.progress?.(offset, manifest.size)
  }
  check(); options.committing?.()
  const saved = await saveUNITBVDocument(manifest, new Blob(chunks, { type: manifest.mime }), owner)
  // An acknowledgement failure cannot undo an atomic local save.
  let acknowledged = true
  await requestExtensionDocument(transfer, 'documentComplete', { sha256: manifest.sha256 }).catch(() => { acknowledged = false })
  return { ...saved, acknowledged, received: manifest.size }
}

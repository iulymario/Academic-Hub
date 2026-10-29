export interface DownloadManifest {
  parentFolderUrl?: string; courseId: string; courseUrl: string; resourceUrl: string; sectionId: string; sectionTitle: string
  name: string; mime: string; size: number; sha256: string
}
export const MAX_DOCUMENT_BYTES: number
export const DOCUMENT_CHUNK_BYTES: number
export function documentName(value: unknown): string
export function fileResource(value: unknown): string
export function documentManifest(value: unknown): DownloadManifest
export function decodeChunk(value: unknown, maximum?: number): Uint8Array<ArrayBuffer>

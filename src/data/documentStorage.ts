import { getWorkspace, workspaceDatabase } from './workspace'
import type { CourseDocument, DocumentUpload } from '../types/documents'

export const DOCUMENT_DB_NAME = 'academic-hub-documents'
const openings = new Map<string, Promise<IDBDatabase>>()

function database(owner: string): Promise<IDBDatabase> {
  const name = workspaceDatabase(DOCUMENT_DB_NAME, owner)
  const previous = openings.get(name)
  if (previous) return previous
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    let blocked = false
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('metadata', { keyPath: 'id' }).createIndex('courseKey', 'courseKey')
      db.createObjectStore('bytes')
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => { blocked = true; reject(new Error('IndexedDB blocked')) }
    request.onsuccess = () => {
      const db = request.result
      if (blocked) { db.close(); return }
      db.onversionchange = () => { db.close(); openings.delete(name) }
      resolve(db)
    }
  }).catch(error => { openings.delete(name); throw error })
  openings.set(name, opening)
  return opening
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'))
    transaction.onerror = () => reject(transaction.error)
  })
}

export async function listDocuments(owner = getWorkspace()): Promise<CourseDocument[]> {
  const db = await database(owner)
  const transaction = db.transaction('metadata', 'readonly')
  const completed = done(transaction)
  const request = transaction.objectStore('metadata').getAll()
  await completed
  return request.result as CourseDocument[]
}

export async function getDocumentBlob(id: string, owner = getWorkspace()): Promise<Blob | undefined> {
  const db = await database(owner)
  const transaction = db.transaction('bytes', 'readonly')
  const completed = done(transaction)
  const request = transaction.objectStore('bytes').get(id)
  await completed
  const value: unknown = request.result
  return value instanceof Blob ? value : undefined
}

/** Metadata and bytes commit atomically; a failed write never leaves a partial upload. */
export async function storeDocuments(files: DocumentUpload[], owner = getWorkspace()): Promise<void> {
  const db = await database(owner)
  const transaction = db.transaction(['metadata', 'bytes'], 'readwrite')
  const completed = done(transaction)
  try {
    for (const { metadata, blob } of files) {
      transaction.objectStore('metadata').put(metadata)
      transaction.objectStore('bytes').put(blob, metadata.id)
    }
  } catch (error) { transaction.abort(); await completed.catch(() => {}); throw error }
  await completed
}

export async function deleteDocument(id: string, owner = getWorkspace()): Promise<void> {
  const db = await database(owner)
  const transaction = db.transaction(['metadata', 'bytes'], 'readwrite')
  const completed = done(transaction)
  transaction.objectStore('metadata').delete(id)
  transaction.objectStore('bytes').delete(id)
  await completed
}

export async function closeDocumentStorage(): Promise<void> {
  const previous = [...openings.values()]; openings.clear()
  for (const opening of previous) (await opening.catch(() => undefined))?.close()
}

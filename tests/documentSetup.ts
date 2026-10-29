import { beforeEach, afterEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { Blob, File } from 'node:buffer'
import { setWorkspace } from '../src/data/workspace'
import { closeDocumentStorage } from '../src/data/documentStorage'

beforeEach(async () => {
  setWorkspace('guest')
  await closeDocumentStorage()
  globalThis.indexedDB = new IDBFactory()
  // Node Blob supports structured cloning, matching native browser IndexedDB behavior.
  globalThis.Blob = Blob as unknown as typeof globalThis.Blob
  globalThis.File = File as unknown as typeof globalThis.File
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
afterEach(async () => { await closeDocumentStorage() })

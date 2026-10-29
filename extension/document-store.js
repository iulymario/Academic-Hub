let opening
function database() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open('academic-hub-extension-transfers', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files')
    request.onerror = () => reject(new Error('documentStorage'))
    request.onsuccess = () => resolve(request.result)
  }).catch(error => { opening = undefined; throw error })
  return opening
}
export async function stagedFile(id, value) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', value === undefined ? 'readonly' : 'readwrite')
    const store = tx.objectStore('files')
    const request = value === undefined ? store.get(id) : value === null ? store.delete(id) : store.put(value, id)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = tx.onerror = () => reject(new Error('documentStorage'))
  })
}
export async function clearExpiredFiles(now = Date.now()) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite'), request = tx.objectStore('files').openCursor()
    request.onsuccess = () => { const cursor = request.result; if (cursor) { if (!cursor.value?.expiresAt || cursor.value.expiresAt <= now) cursor.delete(); cursor.continue() } }
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(new Error('documentStorage'))
  })
}

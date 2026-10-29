import { workspaceStorage, workspaceKey, workspaceEnvelopeKey, getWorkspace } from '../data/workspace'
import { useEffect, useState } from 'react'
import { BROWSER_COURSES_KEY, browserCatalog, importBrowserCourses, readBrowserCourses } from '../data/browserCourseImport'

export function useBrowserCourses() {
  const [owner] = useState(getWorkspace)
  const [storage] = useState(() => workspaceStorage(owner))
  const [saved, setSaved] = useState(() => readBrowserCourses(storage))
  useEffect(() => {
    const reload = (event: StorageEvent) => {
      if (event.key === workspaceKey(BROWSER_COURSES_KEY, owner) || event.key === workspaceEnvelopeKey(owner) || event.key === null) setSaved(readBrowserCourses(storage))
    }
    window.addEventListener('storage', reload)
    const refresh = () => setSaved(readBrowserCourses(storage))
    window.addEventListener('academic-hub-workspace-updated', refresh)
    return () => { window.removeEventListener('storage', reload); window.removeEventListener('academic-hub-workspace-updated', refresh) }
  }, [])
  const importCourses = (input: unknown, options: { allowNewSynchronized?: boolean } = {}) => {
    // Persist first; a failed write must never result in a success state.
    const result = importBrowserCourses(input, storage, options)
    setSaved({ snapshot: result.snapshot, warning: false })
    return result
  }
  return { courses: browserCatalog(saved.snapshot), warning: saved.warning, importCourses }
}

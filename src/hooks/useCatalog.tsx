import { workspaceStorage } from '../data/workspace'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CATALOG_STORAGE_KEY, courseKey, defaultCatalogPreferences, readCatalogPreferences } from '../data/catalogPreferences'
import type { CatalogPreferences, CourseSort } from '../data/catalogPreferences'
import type { Course } from '../types'

function loadPreferences(storage: ReturnType<typeof workspaceStorage>) {
  try { return readCatalogPreferences(storage) }
  catch { return { preferences: defaultCatalogPreferences(), warning: 'catalog.readError' } }
}

function useCatalogState() {
  const [storage] = useState(workspaceStorage)
  const [initial] = useState(() => loadPreferences(storage))
  const [preferences, setPreferences] = useState(initial.preferences)
  const [warning, setWarning] = useState(initial.warning)
  const current = useRef(preferences)
  useEffect(() => { const reload = () => { const next = loadPreferences(storage); current.current = next.preferences; setPreferences(next.preferences); setWarning(next.warning) }; window.addEventListener('academic-hub-workspace-updated', reload); return () => window.removeEventListener('academic-hub-workspace-updated', reload) }, [storage])
  const update = (next: CatalogPreferences) => {
    current.current = next
    setPreferences(next)
    try { storage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(next)); setWarning('') }
    catch { setWarning('catalog.saveError') }
  }
  const isFavorite = (course: Course) => preferences.favorites.includes(courseKey(course))
  const toggleFavorite = (course: Course) => {
    const key = courseKey(course)
    const before = current.current
    update({ ...before, favorites: before.favorites.includes(key) ? before.favorites.filter(id => id !== key) : [...before.favorites, key] })
  }
  const setSort = (sort: CourseSort) => update({ ...current.current, sort })
  return { preferences, warning, isFavorite, toggleFavorite, setSort }
}

const CatalogContext = createContext<ReturnType<typeof useCatalogState> | null>(null)
export function CatalogProvider({ children }: { children: ReactNode }) {
  const value = useCatalogState()
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}
export function useCatalog() {
  const value = useContext(CatalogContext)
  if (!value) throw new Error('CatalogProvider is required')
  return value
}

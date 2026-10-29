import { courseSource } from './provenance'
import type { Course } from '../types/index.ts'

export type CourseSort = 'asc' | 'desc'
export interface CatalogPreferences { version: 1; favorites: string[]; sort: CourseSort }
export const CATALOG_STORAGE_KEY = 'academic-hub-catalog-v1'
export const courseKey = (course: Course) => `${course.sourcePlatform.id}:${course.id}`
export const defaultCatalogPreferences = (): CatalogPreferences => ({ version: 1, favorites: [], sort: 'asc' })

export function readCatalogPreferences(storage: Pick<Storage, 'getItem'>): { preferences: CatalogPreferences; warning: string } {
  try {
    const raw = storage.getItem(CATALOG_STORAGE_KEY)
    if (!raw) return { preferences: defaultCatalogPreferences(), warning: '' }
    const value = JSON.parse(raw)
    if (!value || value.version !== 1 || !Array.isArray(value.favorites) ||
      !value.favorites.every((key: unknown) => typeof key === 'string') || !['asc', 'desc'].includes(value.sort)) throw new Error('Invalid preferences')
    return { preferences: { version: 1, favorites: [...new Set<string>(value.favorites)], sort: value.sort }, warning: '' }
  } catch { return { preferences: defaultCatalogPreferences(), warning: 'catalog.readError' } }
}

/** Accent-insensitive matching leaves canonical course and professor names untouched. */
export const searchText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim()

export function selectCourses(courses: Course[], options: {
  query: string; category: string; source: string; favoritesOnly: boolean; favorites: string[]; sort: CourseSort; locale: string
}): Course[] {
  const query = searchText(options.query)
  const favorites = new Set(options.favorites)
  const collator = new Intl.Collator(options.locale, { sensitivity: 'base', numeric: true })
  return courses.filter(course =>
    (!query || searchText(`${course.title} ${course.professor} ${course.code}`).includes(query)) &&
    (options.category === 'all' || options.category === 'Toate domeniile' || course.category === options.category) &&
    (options.source === 'all' || courseSource(course) === ({ local: 'demo', 'unitbv-demo': 'demo', 'unitbv-browser': 'unitbv' }[options.source] || options.source)) &&
    (!options.favoritesOnly || favorites.has(courseKey(course)))
  ).sort((a, b) => (collator.compare(a.title, b.title) || collator.compare(courseKey(a), courseKey(b))) * (options.sort === 'asc' ? 1 : -1))
}

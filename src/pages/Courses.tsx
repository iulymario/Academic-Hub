import Select from '../components/ui/Select'
import CatalogDownloads from '../components/documents/CatalogDownloads'
import { useLocale } from '../i18n/useLocale'
import { courseCategory } from '../i18n/content'
import { useTranslation } from 'react-i18next'
import { BookOpen, Search, Star } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CourseCard, PageTitle } from '../components/ui'
import { useCatalog } from '../hooks/useCatalog'
import { selectCourses } from '../data/catalogPreferences'
import type { CourseSort } from '../data/catalogPreferences'
import { courseSource } from '../data/provenance'
import type { Course } from '../types'

export default function Courses({ courses }: { courses: Course[] }) {
  const { t } = useTranslation()
  const { number, locale } = useLocale()
  const { preferences, setSort, warning } = useCatalog()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') || ''
  const category = params.get('category') || 'all'
  const rawSource = params.get('source')
  const source = rawSource === 'local' || rawSource === 'unitbv-demo' ? 'demo' : rawSource === 'unitbv-browser' ? 'unitbv' : ['all', 'unitbv', 'demo', 'unknown'].includes(rawSource || '') ? rawSource! : courses.some(course => courseSource(course) === 'unitbv') ? 'unitbv' : 'unknown'
  const favoritesOnly = params.get('view') === 'favorites'
  const changeFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if ((value === 'all' && key !== 'source') || value === '') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }
  const visible = selectCourses(courses, { query, category, source, favoritesOnly,
    favorites: preferences.favorites, sort: preferences.sort, locale })
  const favoritesEmpty = favoritesOnly && !query.trim() && source === 'all' && category === 'all'
  const noCourses = courses.length === 0
  return <>
    <PageTitle eyebrow={t('courses.eyebrow')} title={t('common.courses')} description={t('courses.description')} />
    <CatalogDownloads courses={courses} />
    <div className="catalog-toolbar">
      <label className="search-box catalog-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label={t('courses.filter')} placeholder={t('courses.search')}
        value={query} onChange={event => changeFilter('q', event.target.value)} /></label>
      <div className="catalog-filters">
        <div className="filter-tabs catalog-tabs" role="group" aria-label={t('catalog.view')}>
          <button type="button" aria-pressed={!favoritesOnly} className={!favoritesOnly ? 'active' : ''} onClick={() => changeFilter('view', 'all')}><BookOpen size={14} />{t('catalog.all')}</button>
          <button type="button" aria-pressed={favoritesOnly} className={favoritesOnly ? 'active' : ''} onClick={() => changeFilter('view', 'favorites')}><Star size={14} />{t('catalog.favorites')}</button>
        </div>
        <label>{t('catalog.source')}<Select aria-label={t('catalog.source')} value={source} onValueChange={value => changeFilter('source', value)}>
          {['unitbv', 'demo', 'unknown', 'all'].map(value => <option key={value} value={value}>{t(`refinement.sources.${value}`, { count: value === 'all' ? courses.length : courses.filter(course => courseSource(course) === value).length })}</option>)}
        </Select></label>
        <label>{t('courses.category')}<Select aria-label={t('courses.category')} value={category === 'Toate domeniile' ? 'all' : category} onValueChange={value => changeFilter('category', value)}>
          {['all', 'Informatică', 'Economie', 'Administrarea afacerilor'].map(value => <option key={value} value={value}>{value === 'all' ? t('courses.allCategories') : courseCategory(value, t)}</option>)}
        </Select></label>
        <label>{t('catalog.sort')}<Select aria-label={t('catalog.sort')} value={preferences.sort} onValueChange={value => setSort(value as CourseSort)}>
          <option value="asc">{t('catalog.ascending')}</option><option value="desc">{t('catalog.descending')}</option>
        </Select></label>
      </div>
    </div>
    {warning && <p role="alert" className="storage-warning catalog-warning">{t(warning)}</p>}
    <div className="section-heading catalog-results"><h2>{t('courses.semester')}</h2><p role="status" aria-live="polite" aria-atomic="true">{t('catalog.results', { visible: number(visible.length), total: number(courses.length) })}</p></div>
    {visible.length > 0 ? <div className="courses-grid">{visible.map(course => <CourseCard course={course} showZipDownload key={`${course.sourcePlatform.id}:${course.id}`} />)}</div> :
      <div className="empty-state catalog-empty">
        {favoritesEmpty ? <Star size={32} aria-hidden="true" /> : noCourses ? <BookOpen size={32} aria-hidden="true" /> : <Search size={32} aria-hidden="true" />}
        <h2>{t(noCourses ? 'catalog.noCourses' : favoritesEmpty ? 'catalog.noFavorites' : 'courses.empty')}</h2>
        <p>{t(noCourses ? 'catalog.noCoursesText' : favoritesEmpty ? 'catalog.noFavoritesText' : 'courses.emptyText')}</p>
        {noCourses ? <Link to="/elearning" className="button primary">{t('elearning.import')}</Link> : <button type="button" className="button secondary" onClick={() => setParams({}, { replace: true })}>{t(favoritesEmpty ? 'catalog.explore' : 'courses.reset')}</button>}
      </div>}
  </>
}

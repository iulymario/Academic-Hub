import { courseSource } from '../../data/provenance'
import { useCatalog } from '../../hooks/useCatalog'
import CourseCardZip from '../documents/CourseCardZip'
import { courseCategory, sourceName } from '../../i18n/content'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { ArrowUpRight, Brain, Code2, Database, Sigma, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Course } from '../../types'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) { return <section className={`card ${className}`}>{children}</section> }
export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) { return <div className="page-title"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div> }
export function CourseIcon({ course }: { course: Course }) { const Icon = { code: Code2, math: Sigma, brain: Brain, database: Database }[course.icon]; return <span className={`course-icon ${course.color}`}><Icon size={23} /></span> }
export function Progress({ value, label }: { value: number; label?: string }) { const { t } = useTranslation(); return <div className="progress" role="progressbar" aria-label={label || t('courses.progressLabel')} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${value}%` }} /></div> }
export function CourseCard({ course, showZipDownload = false }: { course: Course; showZipDownload?: boolean }) {
  const { t } = useTranslation()
  const { isFavorite, toggleFavorite } = useCatalog()
  const favorite = isFavorite(course)
  return <article className="card course-card">
    <Link className="course-card-link" to={`/courses/${course.id}`} aria-label={t('catalog.openCourse', { title: course.title })}>
      <div className="course-card-top"><CourseIcon course={course} /><span className="tiny muted">{course.code}</span></div>
      <p className="tiny muted course-category">{courseCategory(course.category, t)}</p>
      <h3>{course.title}</h3>
      <p className="tiny muted course-professor">{course.professor || t('extensionImport.unknownProfessor')}</p>
      <p className="course-source"><span>{t('catalog.source')}:</span> {sourceName(course, t)}</p>
      {courseSource(course) === 'demo' && <span className="course-source-badge">{t('courses.demoBadge')}</span>}
      <p className="course-source-badge">{t(`workspace.${courseSource(course)}`)}</p>
      <div className="course-footer"><span>{t('dashboard.continue')}</span><ArrowUpRight size={16} /></div>
    </Link>
    <button type="button" className={`favorite-button ${favorite ? 'is-favorite' : ''}`} aria-pressed={favorite}
      aria-label={t(favorite ? 'catalog.removeFavorite' : 'catalog.addFavorite', { title: course.title })}
      title={t(favorite ? 'catalog.removeFavorite' : 'catalog.addFavorite', { title: course.title })}
      onClick={() => toggleFavorite(course)}><Star size={18} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" /></button>
    {(showZipDownload || course.sourcePlatform.id === 'unitbv-browser') && <CourseCardZip course={course} />}
  </article>
}

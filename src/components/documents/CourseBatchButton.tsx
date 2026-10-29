import { useNavigate } from 'react-router-dom'
import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../../types'
import { courseIdentity } from '../../../extension/validation.js'
import { useDocuments } from '../../hooks/useDocuments'
import { courseKey } from '../../data/catalogPreferences'
import { useLocale } from '../../i18n/useLocale'

export default function CourseBatchButton({ course }: { course: Course }) {
  const { t } = useTranslation()
  const navigate = useNavigate(), { number } = useLocale()
  const { documents, availableIds } = useDocuments()
  const available = documents.filter(document => document.courseKey === courseKey(course) && availableIds.includes(document.id)).length
  let id = ''
  try { id = courseIdentity(course.originalCourseUrl?.url).id } catch { /* Never infer a Moodle identity from a title. */ }
  const count = course.sections.flatMap(section => section.activities).filter(activity => ['resource', 'file'].includes(activity.type)).length
  return <div className="course-card-download">
    <p className="course-card-file-count">{t('batchDownload.knownFiles', { count })}<span>{t('documents.cardFileCount', { count: available, formattedCount: number(available) })}</span><span>{t('batchDownload.cardNote')}</span></p>
    {id ? <button type="button" className="button primary course-card-zip" onClick={event => { event.preventDefault(); event.stopPropagation(); navigate(`/extension-import#batchCourse=${id}`) }} aria-label={`${t('documents.cardZip')}: ${course.title}`}><Download size={18} aria-hidden="true" />{t('documents.cardZip')}</button> : <p role="status">{t('batchDownload.unknownCourse')}</p>}
  </div>
}

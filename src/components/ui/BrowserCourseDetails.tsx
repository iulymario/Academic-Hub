import CourseBatchButton from '../documents/CourseBatchButton'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Card, CourseIcon, PageTitle } from '.'
import type { Course } from '../../types'
import { courseKey } from '../../data/catalogPreferences'
import BrowserSectionsView from './BrowserSectionsView'

export default function BrowserCourseDetails({ course }: { course: Course }) {
  const { t } = useTranslation()
  return <>
    <Link className="back-link" to="/courses"><ArrowLeft size={16} />{t('common.allCourses')}</Link>
    <PageTitle eyebrow={t('extensionImport.catalogSource')} title={course.title} description={t('unitbvDownload.metadataNote')} action={<CourseIcon course={course} />} />
    <Card className="browser-course-overview"><div className="browser-course-overview-top"><p className="course-source-badge">{t('unitbvDownload.resourceStatus')}</p>
      {course.originalCourseUrl && <a className="activity-open-link" href={course.originalCourseUrl.url} target="_blank" rel="noopener noreferrer">{t('elearning.open')}<ExternalLink size={14} /><span className="sr-only">{t('elearning.newTab')}</span></a>}</div><dl className="connection-details">
      <div><dt>{t('extensionImport.professor')}</dt><dd>{course.professor || t('extensionImport.unknownProfessor')}</dd></div>
      <div><dt>{t('common.university')}</dt><dd>{course.university}</dd></div>
      <div><dt>{t('catalog.source')}</dt><dd>{t('extensionImport.source')}</dd></div>
    </dl><CourseBatchButton course={course} />
    {!course.sections.length && <p className="muted tiny mt-3">{t('extensionImport.noFiles')}</p>}
    <details className="browser-course-help"><summary>{t('activityView.syncHelp')}</summary><p>{t('courseSync.instructions')}</p></details></Card>
    <BrowserSectionsView courseTitle={course.title} courseUrl={course.originalCourseUrl?.url} courseKey={courseKey(course)} sections={course.sections} lastSyncedAt={course.lastMetadataSyncAt} />
  </>
}

import { courseDescription, activityDescription, facultyLabel, sourceName } from '../../i18n/content'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Bell, ClipboardList, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Course } from '../../types'
import { Card, CourseIcon, PageTitle } from './index'

export default function ImportedCourseDetails({ course }: { course: Course }) { const { t } = useTranslation();
  return <>
    <Link to="/courses" className="back-link"><ArrowLeft size={16} />{t('common.allCourses')}</Link>
    <PageTitle eyebrow={t('imported.eyebrow')} title={course.title} description={courseDescription(course, t)} action={<CourseIcon course={course} />} />
    <div className="details-grid">
      <Card>
        <h2>{t('imported.sections')}</h2>
        <p className="muted tiny mt-2">{t('imported.structure')}</p>
        {course.sections.map(section => <section className="imported-section" key={section.id} aria-labelledby={section.id}>
          <h3 id={section.id}>{section.title}</h3>
          {section.activities.length === 0 ? <p className="muted tiny mt-3">{t('imported.empty')}</p> :
            section.activities.map(activity => <details className="imported-activity" key={activity.id}>
              <summary>{activity.type === 'announcement' ? <Bell size={17} /> : <ClipboardList size={17} />}<span>{activity.title}<small>{t('imported.example', { type: activity.type === 'announcement' ? t('imported.announcement') : t('imported.assignment') })}</small></span></summary>
              <p>{activityDescription(activity, t)}</p>
            </details>)}
        </section>)}
      </Card>
      <div className="space-y-5">
        <Card>
          <h2>{t('imported.info')}</h2>
          <dl className="connection-details">
            <div><dt>{t('imported.id')}</dt><dd className="course-local-id">{course.id}</dd></div>
            <div><dt>{t('imported.professor')}</dt><dd>{course.professor}</dd></div>
            <div><dt>{t('common.university')}</dt><dd>{course.university}</dd></div>
            {course.faculty && <div><dt>{t('imported.faculty')}</dt><dd>{facultyLabel(course.faculty, t)}</dd></div>}
            <div><dt>{t('imported.source')}</dt><dd>{sourceName(course, t)}</dd></div>
            <div><dt>{t('imported.original')}</dt><dd>{t('imported.unavailable')}</dd></div>
          </dl>
          <p className="muted tiny">{t('imported.note')}</p>
        </Card>
        <Link to="/elearning" className="button secondary w-full">{t('imported.config')} <ExternalLink size={15} /></Link>
      </div>
    </div>
  </>
}

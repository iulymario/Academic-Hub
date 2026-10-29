import { useWorkspaceLifetime } from '../../hooks/useWorkspaceLifetime'
import CourseBatchButton from './CourseBatchButton'
import { useId, useState } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../../types'
import { courseKey } from '../../data/catalogPreferences'
import { useDocuments } from '../../hooks/useDocuments'
import { useLocale } from '../../i18n/useLocale'

/** A sibling of the details link, sharing the existing course-scoped ZIP action. */
export default function CourseCardZip({ course }: { course: Course }) {
  const { t } = useTranslation()
  const capture = useWorkspaceLifetime()
  const { number } = useLocale()
  const { documents, availableIds, loading, busy, progress, downloadZip } = useDocuments()
  const [starting, setStarting] = useState(false)
  const descriptionId = useId()
  const count = documents.filter(doc => doc.courseKey === courseKey(course) && availableIds.includes(doc.id)).length
  const hasResources = documents.some(doc => doc.courseKey === courseKey(course) && doc.origin === 'provider' && availableIds.includes(doc.id))
  if (course.sourcePlatform.id === 'unitbv-browser') return <CourseBatchButton course={course} />
  return <div className="course-card-download">
    <p id={descriptionId} className="course-card-file-count" aria-live="polite">
      {loading ? t('documents.loading') : t('documents.cardFileCount', { count, formattedCount: number(count) })}
      {!loading && count === 0 && <span>{t('documents.cardNoFiles')}</span>}
      {!loading && hasResources && <span>{t('documents.cardResourceNote')}</span>}
    </p>
    <button type="button" className="button primary course-card-zip" disabled={loading || busy || starting || count === 0}
      aria-describedby={descriptionId} aria-busy={starting}
      onClick={async event => {
        event.preventDefault()
        event.stopPropagation()
        const lifetime = capture()
        if (!lifetime?.active()) return
        setStarting(true)
        try { await downloadZip([course]) } finally { if (lifetime.active()) setStarting(false) }
      }}>
      {starting ? <LoaderCircle className="zip-spinner" size={18} aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
      <span>{t(starting ? 'documents.cardCreating' : 'documents.cardZip')}</span>
      {starting && progress !== null && <span>{number(progress / 100, { style: 'percent', maximumFractionDigits: 0 })}</span>}
    </button>
  </div>
}

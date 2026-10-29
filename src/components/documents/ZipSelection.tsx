import { useWorkspaceLifetime } from '../../hooks/useWorkspaceLifetime'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../../types'
import { courseKey } from '../../data/catalogPreferences'
import { documentSections } from '../../types/documents'
import { useDocuments } from '../../hooks/useDocuments'
import { useLocale } from '../../i18n/useLocale'
import Modal from '../ui/Modal'
import DocumentFeedback from './DocumentFeedback'

export default function ZipSelection({ courses, onClose }: { courses: Course[]; onClose: () => void }) {
  const { t } = useTranslation()
  const capture = useWorkspaceLifetime()
  const { number } = useLocale()
  const { documents, loading, busy, downloadZip } = useDocuments()
  const [selected, setSelected] = useState<string[]>([])
  const files = documents.filter(doc => courses.some(course => courseKey(course) === doc.courseKey))
  const selection = selected.filter(id => files.some(doc => doc.id === id))
  const toggle = (ids: string[], checked: boolean) => setSelected(previous => checked ? [...new Set([...previous, ...ids])] : previous.filter(id => !ids.includes(id)))
  return <Modal title={t('documents.selectDownload')} onClose={onClose}>
    <p className="muted tiny mb-4">{t('documents.selectionNote')}</p>
    <DocumentFeedback />
    {loading ? <p role="status">{t('documents.loading')}</p> : files.length === 0 ? <p>{t('documents.noFiles')}</p> : <>
      <label className="document-checkbox"><input type="checkbox" disabled={busy} checked={selection.length === files.length} onChange={event => toggle(files.map(doc => doc.id), event.target.checked)} />{t('documents.selectAll')}</label>
      <div className="zip-selection-list">{courses.map(course => {
        const courseFiles = files.filter(doc => doc.courseKey === courseKey(course))
        if (!courseFiles.length) return null
        return <fieldset key={courseKey(course)}><legend>{course.title}</legend>
          <label className="document-checkbox"><input type="checkbox" disabled={busy} checked={courseFiles.every(doc => selection.includes(doc.id))} onChange={event => toggle(courseFiles.map(doc => doc.id), event.target.checked)} />{t('documents.selectCourse', { title: course.title })}</label>
          {documentSections.map(section => {
            const sectionFiles = courseFiles.filter(doc => doc.section === section)
            if (!sectionFiles.length) return null
            return <fieldset className="zip-section" key={section}><legend>{t(`documents.sections.${section}`)}</legend>
              {sectionFiles.map(doc => <label className="document-checkbox" key={doc.id}><input type="checkbox" disabled={busy} checked={selection.includes(doc.id)} onChange={event => toggle([doc.id], event.target.checked)} /><span>{doc.name}</span></label>)}
            </fieldset>
          })}
        </fieldset>
      })}</div>
    </>}
    <div className="document-modal-actions"><span role="status" className="muted tiny">{t('documents.selected', { count: selection.length, formattedCount: number(selection.length) })}</span><button className="button primary" disabled={busy || loading || !selection.length} onClick={async () => { const lifetime = capture(); if (!lifetime?.active()) return; if (await downloadZip(courses, selection) && lifetime.active()) onClose() }}>{t('documents.downloadSelected')}</button></div>
  </Modal>
}

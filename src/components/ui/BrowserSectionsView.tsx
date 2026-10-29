import ImportedDocumentActions from '../documents/ImportedDocumentActions'
import { resourceAvailability } from '../../documents/resourceAvailability'
import { lazy, Suspense, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, ChevronDown, ChevronsDownUp, ChevronsUpDown, ExternalLink, Layers, Search, ShieldCheck, X } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { Card } from '.'
import { activityPresentation, activitySearchText, originalActivityLink } from './activityPresentation'
import type { ActivityFilter, ActivityItem } from './activityPresentation'
import './BrowserSectionsView.css'
import { useDocuments } from '../../hooks/useDocuments'

const ImportedFolderActions = lazy(() => import('../documents/ImportedFolderActions'))
const AssignmentPreparation = lazy(() => import('../assignments/AssignmentPreparation'))

interface Section { id: string; title: string; activities: ActivityItem[] }
const filters: ActivityFilter[] = ['all', 'documents', 'assignments', 'announcements', 'links']

export default function BrowserSectionsView({ sections, lastSyncedAt, courseKey, courseUrl, courseTitle }: { sections: Section[]; lastSyncedAt?: string; courseKey?: string; courseUrl?: string; courseTitle?: string }) {
  const { t } = useTranslation(), { date, number } = useLocale()
  const instanceId = useId()
  const [preparing, setPreparing] = useState<ActivityItem | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ActivityFilter>('all')
  // Short previews remain fully visible; long courses initially show only their first section.
  const [closed, setClosed] = useState(() => new Set(sections.length > 3 ? sections.slice(1).map(section => section.id) : []))
  const search = activitySearchText(query)
  const active = Boolean(search) || filter !== 'all'
  const allActivities = sections.flatMap(section => section.activities)
  const counts = Object.fromEntries(filters.map(value => [value, allActivities.filter(activity => value === 'all' || activityPresentation(activity).filter === value).length]))
  const visible = sections.map((section, index) => ({ ...section, index, matches: section.activities.filter(activity =>
    (filter === 'all' || activityPresentation(activity).filter === filter) && (!search || activitySearchText(activity.title).includes(search)))
  })).filter(section => !active || section.matches.length > 0)
  const visibleCount = visible.reduce((count, section) => count + section.matches.length, 0)
  const toggleSection = (id: string) => setClosed(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const reset = () => { setQuery(''); setFilter('all'); setClosed(new Set()) }

  return <Card className="browser-sections activity-browser mt-5">
    <div className="activity-browser-heading"><div><p className="eyebrow">{t('activityView.eyebrow')}</p><h2>{t('courseSync.sections')}</h2></div>
      <span className="activity-metadata-badge"><ShieldCheck size={14} aria-hidden="true" />{t(courseKey ? 'unitbvDownload.resourceStatus' : 'activityView.metadataOnly')}</span></div>
    {courseKey && <StorageFeedback />}
    <p className="activity-browser-description">{t(courseKey ? 'unitbvDownload.metadataNote' : 'activityView.metadataNote')}</p>
    {lastSyncedAt && <p className="activity-sync-time">{t('courseSync.lastSync', { time: date(lastSyncedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
    <div className="activity-toolbar">
      <div className="activity-search"><Search size={17} aria-hidden="true" />
        <input type="search" aria-label={t('activityView.searchLabel')} placeholder={t('activityView.searchPlaceholder')} value={query} onChange={event => { setQuery(event.target.value); setClosed(new Set()) }} />
        {query && <button type="button" className="activity-clear" aria-label={t('activityView.clearSearch')} onClick={() => { setQuery(''); setClosed(new Set()) }}><X size={15} aria-hidden="true" /></button>}
      </div>
      <div className="activity-filter-list" role="group" aria-label={t('activityView.filtersLabel')}>
        {filters.map(value => <button type="button" key={value} className={`activity-filter ${filter === value ? 'active' : ''}`} aria-pressed={filter === value}
          onClick={() => { setFilter(value); setClosed(new Set()) }}>{t(`activityView.filters.${value}`)}<span aria-hidden="true">{number(counts[value])}</span></button>)}
      </div>
    </div>
    <div className="activity-results-bar"><p role="status" aria-live="polite">{t('activityView.results', { shown: number(visibleCount), total: number(allActivities.length) })}</p>
      <div className="activity-section-controls"><button type="button" disabled={!visible.length} onClick={() => setClosed(new Set())}><ChevronsUpDown size={14} aria-hidden="true" />{t('activityView.expandAll')}</button>
        <button type="button" disabled={!visible.length} onClick={() => setClosed(new Set(sections.map(section => section.id)))}><ChevronsDownUp size={14} aria-hidden="true" />{t('activityView.collapseAll')}</button></div></div>
    {!allActivities.length && <p role="status" className="activity-empty">{t('courseSync.noActivities')}</p>}
    {active && !visible.length && <div className="activity-empty"><Search size={23} aria-hidden="true" /><h3>{t('activityView.noMatches')}</h3><p>{t('activityView.noMatchesHint')}</p><button type="button" className="button secondary" onClick={reset}>{t('activityView.reset')}</button></div>}
    <div className="activity-section-list">{visible.map(section => {
      const open = !closed.has(section.id), panelId = `${instanceId}-section-${section.index}`, headingId = `${panelId}-heading`
      return <section className={`activity-section ${open ? 'is-open' : ''}`} key={section.id}>
        <h3 aria-label={section.title}><button type="button" className="activity-section-toggle" id={headingId} aria-labelledby={`${panelId}-name`} aria-describedby={`${panelId}-count`} aria-expanded={open} aria-controls={panelId} onClick={() => toggleSection(section.id)}>
          <span className="activity-section-icon"><Layers size={17} aria-hidden="true" /></span><span className="activity-section-name" id={`${panelId}-name`}>{section.title}</span>
          <span className="activity-section-count" id={`${panelId}-count`}>{t('activityView.count', { count: section.matches.length, formatted: number(section.matches.length) })}</span><ChevronDown size={17} className="activity-section-chevron" aria-hidden="true" /></button></h3>
        <div id={panelId} aria-labelledby={headingId} className="activity-section-panel" hidden={!open}>
          {!section.matches.length ? <p className="activity-section-empty">{t('courseSync.empty')}</p> : <ul className="activity-rows">{section.matches.map((activity, index) => {
            const style = activityPresentation(activity), Icon = style.icon, url = originalActivityLink(activity.url)
            const fileMetadata = style.filter === 'documents'
            return <li key={`${activity.url || activity.title}-${index}`} className={`activity-row activity-tone-${style.tone}`}>
              <span className="activity-type-icon"><Icon size={19} aria-hidden="true" /></span>
              <div className="activity-row-content"><strong className="activity-row-title">{activity.title}</strong>
                <div className="activity-row-meta"><span className="activity-type-label">{t(style.label === 'unknown' ? 'activityView.unknownType' : `courseSync.types.${style.label}`)}</span>
                  {activity.parentFolderUrl && <span>{t('folderView.child')}</span>}
                  {style.format && <span className="activity-format">{style.format}</span>}
                  {fileMetadata && courseKey && (activity.type === 'file' || activity.type === 'resource') ? <ResourceStatus courseKey={courseKey} activity={activity} /> : fileMetadata && <span className="activity-file-status" title={t('courseSync.noBytes')}>{t('activityView.notDownloaded')}<span className="sr-only">{t('courseSync.noBytes')}</span></span>}
                  {activity.deadlineText && <span className="activity-deadline" title={activity.deadlineText}><CalendarDays size={13} aria-hidden="true" /><span className="sr-only">{t('activityView.deadlineLabel')}: </span>{activity.deadlineText}</span>}
                </div>
              </div>
              {activity.type === 'folder' ? <Suspense fallback={<span role="status">{t('documents.loading')}</span>}><ImportedFolderActions activity={activity} children={allActivities.filter(file => file.parentFolderUrl === activity.url)} courseKey={courseKey} courseUrl={courseUrl} /></Suspense> : courseKey && activity.type === 'assignment' ? <div className="assignment-row-actions"><button type="button" className="button secondary" aria-label={t('assignments.prepareNamed', { title: activity.title })} onClick={() => setPreparing(activity)}>{t('assignments.prepare')}</button>{url && <a className="activity-open-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`${t('activityView.openNamed', { title: activity.title })} ${t('elearning.newTab')}`}>{t('courseSync.openActivity')}<ExternalLink size={14} aria-hidden="true" /></a>}</div> : courseKey && style.filter === 'documents' ? <ImportedDocumentActions courseKey={courseKey} courseUrl={courseUrl} activity={activity} /> : url ? <a className="activity-open-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`${t('activityView.openNamed', { title: activity.title })} ${t('elearning.newTab')}`}><span>{t('courseSync.openActivity')}</span><ExternalLink size={14} aria-hidden="true" /></a> : <span className="activity-no-link">{t('activityView.noLink')}</span>}
            </li>
          })}</ul>}
        </div>
      </section>
    })}</div>
    {preparing && <Suspense fallback={<p role="status">{t('assignments.loading')}</p>}><AssignmentPreparation courseTitle={courseTitle || t('assignments.unknownCourse')} courseUrl={courseUrl} activity={preparing} onClose={() => setPreparing(null)} /></Suspense>}
    <details className="activity-capture-note"><summary>{t('activityView.captureNote')}</summary><p>{t('courseSync.partial')}</p></details>
  </Card>
}

function ResourceStatus({ courseKey, activity }: { courseKey: string; activity: ActivityItem }) {
  const { t } = useTranslation()
  const { documents, availableIds } = useDocuments()
  const status = resourceAvailability(activity, courseKey, documents, availableIds)
  const available = status === 'downloaded'
  return <span className={`activity-file-status ${available ? 'is-available' : ''}`} title={t(available ? 'unitbvDownload.source' : 'unitbvDownload.help')}>{available ? t('unitbvDownload.downloaded') : <><span>{t('unitbvDownload.notDownloaded')}</span><span className="sr-only">{t('courseSync.noBytes')}</span>{' · '}<span>{t(status === 'available' ? 'refinement.available' : 'refinement.unsupported')}</span></>}</span>
}

function StorageFeedback() {
  const { t } = useTranslation(), { error } = useDocuments()
  return error ? <p role="alert" className="storage-warning">{t(error)}</p> : null
}

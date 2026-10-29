import Select from '../components/ui/Select'
import { useLocale } from '../i18n/useLocale'
import { useTranslation } from 'react-i18next'
import { BookOpen, ExternalLink, Link2, RefreshCw, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, PageTitle } from '../components/ui'
import { faculties, PLATFORM_URL, UNITBV } from '../providers/MockELearningProvider'
import type { useELearning } from '../hooks/useELearning'
import type { Faculty } from '../types'

export default function ELearningConnection({ connection }: { connection: ReturnType<typeof useELearning> }) { const { t } = useTranslation(); const { date, number } = useLocale();
  const { snapshot, status, warning, message, operationError, lastAction, importDemo, importingDemo, syncNow, selectFaculty } = connection
  const busy = status === 'syncing' || importingDemo
  const lastImport = snapshot.lastImportAt ? date(snapshot.lastImportAt, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest',
  }) : t('elearning.noImport')
  const feedback = <div role={operationError ? 'alert' : 'status'} aria-live={operationError ? 'assertive' : 'polite'} aria-atomic="true"
    className={message ? operationError ? 'storage-warning' : 'connection-feedback' : 'sr-only'}>{message ? t(message.key, message.values) : ''}</div>
  return <>
    <PageTitle eyebrow={t('elearning.eyebrow')} title={t('common.elearning')}
      description={t('elearning.description')}
      action={<span className="demo-badge"><span className="status-dot" />{t('common.demo')}</span>} />
    {warning && <p role="alert" className="storage-warning mb-5">{t(warning)}</p>}
    <Card className="mb-5"><h2>{t('extensionImport.title')}</h2><p className="muted mt-3">{t('extensionImport.instructions')}</p><Link className="text-link mt-3" to="/extension-import">{t('extensionImport.open')}</Link></Card>
    <div className="elearning-grid" aria-busy={busy}>
      <Card>
        <div className="connection-heading"><span className="course-icon emerald"><Link2 size={23} /></span><div><h2>{t('elearning.platform')}</h2><p className="muted tiny">{t('elearning.localConfig')}</p></div></div>
        <dl className="connection-details">
          <div><dt>{t('common.university')}</dt><dd>{UNITBV}</dd></div>
          <div><dt>{t('elearning.url')}</dt><dd><a href={PLATFORM_URL} target="_blank" rel="noopener noreferrer">{PLATFORM_URL}<ExternalLink size={13} /><span className="sr-only">{t('elearning.newTab')}</span></a></dd></div>
          <div><dt>{t('elearning.connection')}</dt><dd><span className="connection-status">{t('elearning.disconnected')}</span></dd></div>
        </dl>
        <label className="faculty-label" htmlFor="faculty">{t('elearning.faculty')}<Select aria-label={t('elearning.faculty')} id="faculty" value={snapshot.preferences.faculty} disabled={busy} onValueChange={value => selectFaculty(value as Faculty)}>{faculties.map(faculty => <option key={faculty.value} value={faculty.value}>{faculty.value === 'OTHER' ? t('elearning.otherFaculty') : faculty.label}</option>)}</Select></label>
        <p className="muted tiny mt-3">{t('elearning.selectionNote')}</p>
        <div className="connection-actions">
          <a className="button secondary" href={PLATFORM_URL} target="_blank" rel="noopener noreferrer">{t('elearning.open')} <ExternalLink size={16} /><span className="sr-only">{t('elearning.newTab')}</span></a>
          <button type="button" className="button primary" onClick={() => void importDemo()} disabled={busy}><BookOpen size={16} />{importingDemo ? t('elearning.importing') : t('elearning.import')}</button>
        </div>
        {lastAction !== 'sync' && feedback}
        <p className="muted tiny mt-4">{t('elearning.importSteps')}</p>
        {snapshot.courses.length > 0 && <Link to="/courses?source=demo" className="text-link mt-5">{t('elearning.viewCourses')}</Link>}
      </Card>
      <div className="space-y-5">
        <Card>
          <h2>{t('elearning.syncTitle')}</h2>
          <dl className="connection-details">
            <div><dt>{t('elearning.status')}</dt><dd>{t(`sync.states.${status}`)}</dd></div>
            <div><dt>{t('elearning.lastImport')}</dt><dd>{lastImport}<small className="muted block mt-1">{t('elearning.timezone')}</small></dd></div>
            <div><dt>{t('elearning.count')}</dt><dd>{number(snapshot.courses.length)}</dd></div><div><dt>{t('sync.lastSuccess')}</dt><dd>{snapshot.lastSuccessfulSyncAt ? date(snapshot.lastSuccessfulSyncAt, { dateStyle: 'medium', timeStyle: 'short' }) : t('sync.never')}</dd></div><div><dt>{t('sync.resourceCount')}</dt><dd>{number(snapshot.resources.filter(resource => resource.downloadable).length)}</dd></div>{snapshot.lastSyncSummary && <div><dt>{t('sync.lastResult')}</dt><dd>{t('sync.counts', snapshot.lastSyncSummary)}</dd></div>}
          </dl>
          <button type="button" className="button secondary w-full" disabled={busy} onClick={() => void syncNow()}><RefreshCw size={16} />{t('elearning.sync')}<span className="sr-only">{t('elearning.syncAccessible')}</span></button>
          {lastAction === 'sync' && feedback}
          <p className="muted tiny mt-3">{t('sync.manualNote')}</p>
        </Card>
        <Card className="connection-note"><ShieldCheck size={22} /><div><h3>{t('elearning.demoOnly')}</h3><p>{t('elearning.disclaimer')}</p></div></Card>
      </div>
    </div>
  </>
}

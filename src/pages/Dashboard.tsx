import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { BookOpen, CalendarDays } from 'lucide-react'
import { Card, CourseCard, PageTitle } from '../components/ui'
import { courseSource } from '../data/provenance'
import { courseDeadlines } from '../data/plannerStorage'
import { courseKey } from '../data/catalogPreferences'
import { assignmentDeadline } from '../assignments/deadline'
import { useLocale } from '../i18n/useLocale'
import type { Course, StudyTask } from '../types'

export default function Dashboard({ courses, name, tasks }: { accountMode?: boolean; courses: Course[]; name: string; tasks: StudyTask[]; toggleTask: (id: string) => void }) {
  const { t } = useTranslation(), { number, date } = useLocale()
  const real = courses.filter(c => courseSource(c) === 'unitbv'), deadlines = courseDeadlines(real)
  const personal = tasks.filter(task => task.source === 'personal' && !task.done)
  return <><PageTitle eyebrow={t('dashboard.eyebrow')} title={t('dashboard.greeting', { name: name.split(' ')[0] })} description={t('workspace.dashboardDescription')} />
    <section className="hero-banner academic-hero"><div className="hero-content"><h2>{t('dashboard.hero')} <span>{t('dashboard.heroAccent')}</span></h2><p>{t('workspace.realSummary', { count: real.length, deadlines: deadlines.length })}</p></div><Link className="button secondary" to="/study-planner">{t('common.planner')}</Link></section>
    <div className="stats-grid real-stats"><Card><BookOpen aria-hidden="true" /><h2>{number(real.length)}</h2><p>{t('workspace.realCourses')}</p></Card><Card><CalendarDays aria-hidden="true" /><h2>{number(deadlines.length)}</h2><p>{t('workspace.observedDeadlines')}</p></Card></div>
    <div className="section-heading"><h2>{t('common.courses')}</h2><Link to="/courses">{t('common.allCourses')}</Link></div>
    <div className="dashboard-courses">{(real.length ? real : courses.filter(course => courseSource(course) !== 'demo')).map(course => <CourseCard key={courseKey(course)} course={course} />)}</div>
    {!real.length && <Link className="text-link" to="/courses?source=all">{t('refinement.exploreSources')}</Link>}
    {!courses.length && <Card><p>{t('workspace.emptyAccount')}</p><Link className="button primary" to="/settings">{t('workspace.importTitle')}</Link></Card>}
    <div className="dashboard-bottom"><Card><h2>{t('workspace.observedDeadlines')}</h2><p className="muted">{t('workspace.deadlineFoundation')}</p>{deadlines.map(item => { const parsed = assignmentDeadline(item.deadlineText); return <div className="deadline" key={item.id}><div><h3>{item.title}</h3><p>{real.find(c => courseKey(c) === item.courseKey)?.title}</p><span>{parsed.value ? date(parsed.value, parsed.dateOnly ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' }) : item.deadlineText}</span></div></div> })}{!deadlines.length && <p>{t('workspace.noDeadlines')}</p>}</Card>
    <Card><h2>{t('workspace.personal')}</h2>{personal.map(task => <p key={task.id}>{task.title}</p>)}{!personal.length && <p>{t('workspace.noPersonal')}</p>}<Link className="planner-link" to="/study-planner">{t('header.openPlanner')}</Link></Card></div>
  </>
}

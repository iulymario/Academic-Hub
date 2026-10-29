import { GUEST, getWorkspace, setWorkspace, workspaceStorage } from './data/workspace'
import { readPlanner, PLANNER_KEY } from './data/plannerStorage'
import { AccountSettings } from './auth/AccountWorkspace'
import GuestImport from './components/auth/GuestImport'
import ExtensionImport from './pages/ExtensionImport'
import { useBrowserCourses } from './hooks/useBrowserCourses'
import { DocumentProvider } from './hooks/useDocuments'
import { CatalogProvider } from './hooks/useCatalog'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Navigate, Link, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import AppLayout from './components/layout/AppLayout'
import Dashboard from './pages/Dashboard'
import Courses from './pages/Courses'
import CourseDetails from './pages/CourseDetails'
import StudyPlanner from './pages/StudyPlanner'
import Settings from './pages/Settings'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { AuthRoutes } from './auth/AuthRoutes'
import { courses as sampleCourses } from './data/mock'
import ELearningConnection from './pages/ELearningConnection'
import { useELearning } from './hooks/useELearning'
import { mergeCourses } from './data/elearningStorage'
import type { Profile, StudyTask } from './types'

const defaultProfile: Profile = { name: 'Student demo', email: 'student@example.com', university: 'Academia de Studii Economice din București', notifications: true }
function readProfile(): Profile { try { const p = JSON.parse(workspaceStorage().getItem('academic-hub-profile') || 'null'); if (p && typeof p.name === 'string' && p.name.trim() && typeof p.email === 'string' && typeof p.university === 'string' && typeof p.notifications === 'boolean') return p } catch { /* Recover via Settings; never change raw data here. */ } return defaultProfile }
function LocalWorkspace({ owner }: { owner: string }) {
  const { t } = useTranslation(), auth = useAuth(), connection = useELearning(), browserCourses = useBrowserCourses()
  const courses = mergeCourses(mergeCourses(owner === GUEST ? sampleCourses : [], connection.snapshot.courses), browserCourses.courses)
  const [storage] = useState(() => workspaceStorage(owner)), [profile, setProfile] = useState<Profile>(readProfile)
  const [initialPlanner] = useState(() => { try { return { state: readPlanner(owner), error: '' } } catch { return { state: { version: 1 as const, tasks: [], deadlines: [] }, error: 'workspace.corrupt' } } })
  const [planner, setPlanner] = useState(initialPlanner.state)
  const [plannerError, setPlannerError] = useState(initialPlanner.error)
  const [profileError, setProfileError] = useState('')
  const { pathname } = useLocation()
  const reloadPlanner = () => { try { setPlanner(readPlanner(owner)); setPlannerError('') } catch { setPlannerError('workspace.corrupt') } }
  useEffect(() => { window.addEventListener('academic-hub-workspace-updated', reloadPlanner); return () => window.removeEventListener('academic-hub-workspace-updated', reloadPlanner) }, [owner])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const changeTasks = (update: (tasks: StudyTask[]) => StudyTask[]) => {
    if (plannerError === 'workspace.corrupt') return
    try { const next = { ...planner, tasks: update(planner.tasks) }; storage.setItem(PLANNER_KEY, JSON.stringify(next)); setPlanner(next); setPlannerError('') }
    catch { setPlannerError('workspace.saveError') }
  }
  const toggleTask = (id: string) => changeTasks(tasks => tasks.map(task => task.id === id ? { ...task, done: !task.done } : task))
  const saveProfile = (next: Profile) => { try { storage.setItem('academic-hub-profile', JSON.stringify(next)); setProfile(next); setProfileError(''); return true } catch { setProfileError('workspace.saveError'); return false } }
  const name = auth.session ? (typeof auth.session.user.user_metadata.full_name === 'string' ? auth.session.user.user_metadata.full_name : auth.session.user.email || '') : profile.name
  return <CatalogProvider><DocumentProvider resources={connection.snapshot.resources}>{plannerError && <p className="storage-warning" role="alert">{t(plannerError)}</p>}{profileError && <p className="storage-warning" role="alert">{t(profileError)}</p>}<Routes><Route element={<AppLayout name={name} />}>
    <Route index element={<Dashboard courses={courses} name={name} tasks={planner.tasks} toggleTask={toggleTask} />} />
    <Route path="dashboard" element={<Dashboard courses={courses} name={name} tasks={planner.tasks} toggleTask={toggleTask} />} />
    <Route path="courses" element={<Courses courses={courses} />} /><Route path="courses/:courseId" element={<CourseDetails courses={courses} key={pathname} />} />
    <Route path="study-planner" element={<StudyPlanner courses={courses} tasks={planner.tasks} toggleTask={toggleTask} addTask={task => changeTasks(tasks => [...tasks, task])} deleteTask={id => changeTasks(tasks => tasks.filter(t => t.id !== id))} />} />
    <Route path="elearning" element={<ELearningConnection connection={connection} />} /><Route path="extension-import" element={<ExtensionImport browserCourses={browserCourses} />} />
    <Route path="settings" element={auth.session ? <><AccountSettings /><GuestImport /></> : <Settings profile={profile} save={saveProfile} />} />
    <Route path="account" element={<Navigate to="/settings" replace />} />
    <Route path="*" element={<div className="empty-state"><h1>{t('errors.notFound')}</h1><Link to="/">{t('common.backDashboard')}</Link></div>} />
  </Route></Routes></DocumentProvider></CatalogProvider>
}
export function AppContent() {
  const auth = useAuth(), { pathname } = useLocation(), { t } = useTranslation()
  if (pathname === '/auth/callback') return <AuthRoutes />
  if (auth.loading) return <div className="empty-state" role="status">{t('account.restoring')}</div>
  setWorkspace(auth.session?.user.id || GUEST)
  if (auth.error || auth.recovery || ['/demo', '/update-password', '/login', '/register', '/forgot-password'].includes(pathname) || !auth.session && pathname === '/account') return <AuthRoutes />
  return <LocalWorkspace owner={getWorkspace()} key={getWorkspace()} />
}
export default function App() { return <AuthProvider><AppContent /></AuthProvider> }

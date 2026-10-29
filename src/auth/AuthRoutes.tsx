import { useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Login from '../pages/Login'
import Register from '../pages/Register'
import ForgotPassword from '../pages/ForgotPassword'
import AuthLayout from '../components/auth/AuthLayout'
import PasswordField from '../components/auth/PasswordField'
import { useAuth } from './AuthContext'
import { authError } from './service'
import ConfirmationCallback from './ConfirmationCallback'

function DemoEntry() {
  const { session, service, error: restorationError, clearError } = useAuth(), { t } = useTranslation(), navigate = useNavigate()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  if (!session && !restorationError) return <Navigate to="/" replace />
  return <AuthLayout><section className="auth-card"><h1>{t('account.guestTitle')}</h1><p className="auth-description">{t('account.guestWarning')}</p><button className="auth-submit" disabled={busy} onClick={async () => {
    if (!session) { clearError(); navigate('/', { replace: true }); return }
    if (!service || busy) return; setBusy(true)
    try { const result = await service.logout(); if (result.error) setError(authError(result.error)); else navigate('/', { replace: true }) } catch (e) { setError(authError(e)) } finally { setBusy(false) }
  }}>{t(busy ? 'account.working' : 'account.signOutDemo')}</button><Link className="auth-reset-demo" to="/dashboard">{t('account.backAccount')}</Link>{error && <p role="alert" className="auth-error-summary">{t(error)}</p>}</section></AuthLayout>
}
function UpdatePassword() {
  const { session, service, recovery, clearRecovery } = useAuth(), { t } = useTranslation(), navigate = useNavigate()
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false)
  const lock = useRef(false)
  const permitted = Boolean(session && recovery && service)
  return <AuthLayout><section className="auth-card"><h1>{t('account.updateTitle')}</h1>{done ? <><p role="status" className="auth-description">{t('account.passwordUpdated')}</p><button className="auth-submit" onClick={() => { clearRecovery(); navigate('/dashboard', { replace: true }) }}>{t('account.backAccount')}</button></> : permitted ? <form noValidate onSubmit={async e => {
    e.preventDefault(); if (lock.current) return; setError('')
    if (password.length < 8 || password.length > 128) { setError('auth.errors.passwordLength'); return }
    if (password !== confirm) { setError('auth.errors.passwordMismatch'); return }
    lock.current = true; setBusy(true)
    try { const result = await service!.updatePassword(password); if (result.error) setError(authError(result.error)); else { setDone(true); setPassword(''); setConfirm('') } } catch (e) { setError(authError(e)) } finally { lock.current = false; setBusy(false) }
  }}><PasswordField id="update-password" label={t('auth.password')} value={password} onChange={setPassword} autoComplete="new-password" /><PasswordField id="update-confirm" label={t('auth.confirmPassword')} value={confirm} onChange={setConfirm} autoComplete="new-password" /><button disabled={busy} className="auth-submit">{t(busy ? 'account.working' : 'account.savePassword')}</button>{error && <p role="alert" className="auth-error-summary">{t(error)}</p>}</form> : <><p role="alert" className="auth-description">{t('account.errors.expired')}</p><Link className="auth-demo-button" to="/forgot-password">{t('account.sendReset')}</Link></>}</section></AuthLayout>
}
export function AuthRoutes() {
  const { session, recovery } = useAuth(), { pathname } = useLocation()
  if (recovery && pathname !== '/update-password') return <Navigate to="/update-password" replace />
  return <Routes>
    <Route path="/login" element={session ? <Navigate to="/dashboard" replace /> : <Login />} />
    <Route path="/register" element={session ? <Navigate to="/dashboard" replace /> : <Register />} />
    <Route path="/forgot-password" element={<ForgotPassword />} />
    <Route path="/update-password" element={<UpdatePassword />} />
    <Route path="/auth/callback" element={<ConfirmationCallback />} />
    <Route path="/account" element={<Navigate to={session ? "/settings" : "/login"} replace />} />
    <Route path="/demo" element={<DemoEntry />} />
    <Route path="*" element={<Navigate to={session ? '/dashboard' : '/login'} replace />} />
  </Routes>
}

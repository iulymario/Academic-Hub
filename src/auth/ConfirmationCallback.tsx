import { useEffect, useState } from 'react'
import { CheckCircle2, CircleAlert, LoaderCircle } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AuthLayout from '../components/auth/AuthLayout'
import { useAuth } from './AuthContext'
import { authError } from './service'
import { initialCallbackIntent, inspectCallback } from './callback'

export default function ConfirmationCallback() {
  const { session, service, loading, error, recovery } = useAuth(), location = useLocation(), { t } = useTranslation()
  const [intent] = useState(() => {
    const current = inspectCallback(location.pathname + location.search + location.hash)
    return current.kind !== 'invalid' ? current : initialCallbackIntent
  })
  const [result, setResult] = useState<{ userId?: string; error?: string }>({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (loading || error || recovery || intent.kind !== 'verification' || !session || !service) return
    let live = true
    setResult({})
    // This read validates the session and confirmed email against Supabase, not local storage alone.
    void service.getUser().then(({ data, error: failure }) => {
      if (!live) return
      if (failure) setResult({ error: authError(failure) })
      else if (!data.user || data.user.id !== session.user.id || !data.user.email_confirmed_at) setResult({ error: 'authNav.invalidLink' })
      else setResult({ userId: data.user.id })
    }).catch(e => { if (live) setResult({ error: authError(e) }) })
    return () => { live = false }
  }, [loading, error, recovery, intent.kind, session?.user.id, service, attempt])
  if (recovery) return <Navigate to="/update-password" replace />
  const failure = error || intent.error || (intent.kind !== 'verification' ? 'authNav.invalidLink' : '') || (!loading && !session ? 'account.errors.expired' : '') || result.error
  const success = !loading && !failure && session && result.userId === session.user.id
  const pending = !failure && !success
  return <AuthLayout><section className="auth-card auth-feedback" aria-labelledby="confirmation-title" aria-busy={pending}>
    <span className={`auth-feedback-icon ${failure ? 'is-error' : ''}`}>{pending ? <LoaderCircle className="auth-spinner" aria-hidden="true" /> : success ? <CheckCircle2 aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}</span>
    <h1 id="confirmation-title">{t(pending ? 'authNav.verifying' : success ? 'authNav.confirmedTitle' : 'authNav.confirmationFailed')}</h1>
    <p className="auth-description" role={failure ? 'alert' : 'status'}>{t(failure || (success ? 'authNav.confirmedText' : 'authNav.verifyingText'))}</p>
    {success ? <Link className="auth-submit" to="/dashboard" replace>{t('authNav.goDashboard')}</Link> : failure ? <><Link className="auth-demo-button" to="/login">{t('auth.backLogin')}</Link>{result.error === 'account.errors.network' && <button className="auth-reset-demo" type="button" onClick={() => { setResult({}); setAttempt(n => n + 1) }}>{t('authNav.retry')}</button>}<p className="auth-field-hint">{t('authNav.linkHelp')}</p></> : null}
  </section></AuthLayout>
}

import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AuthLayout from '../components/auth/AuthLayout'
import { useAuth } from '../auth/AuthContext'
import { authError } from '../auth/service'
export default function ForgotPassword() {
  const { t } = useTranslation(), { service } = useAuth()
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false)
  const locked = useRef(false)
  return <AuthLayout><section className="auth-card"><h1>{t('auth.resetTitle')}</h1><p className="auth-description">{t('account.resetDescription')}</p><form noValidate onSubmit={async event => {
    event.preventDefault(); if (locked.current) return; setError(''); setSent(false)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('auth.errors.emailInvalid'); return }
    if (!service) { setError('account.errors.config'); return }
    locked.current = true; setBusy(true)
    try { const result = await service.reset(email); if (result.error) setError(authError(result.error)); else setSent(true) }
    catch (e) { setError(authError(e)) } finally { locked.current = false; setBusy(false) }
  }}><div className="auth-field"><label htmlFor="reset-email">{t('auth.email')}</label><div className="auth-input-wrap"><input id="reset-email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? 'reset-error' : undefined} /></div></div><button className="auth-submit" disabled={busy} aria-busy={busy}>{t(busy ? 'account.working' : 'account.sendReset')}</button>{error && <p id="reset-error" role="alert" className="auth-error-summary">{t(error)}</p>}{sent && <p role="status" className="auth-description">{t('account.resetSent')}</p>}</form><Link className="auth-reset-demo" to="/login">{t('auth.backLogin')}</Link><Link className="auth-reset-demo" to="/demo">{t('auth.continueDemo')}</Link></section></AuthLayout>
}

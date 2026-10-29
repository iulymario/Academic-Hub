import { useId, useRef, useState } from 'react'
import { ArrowRight, Check, FlaskConical, Mail, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { authError } from '../../auth/service'
import { validateAuthForm } from '../../auth/validation'
import type { AuthErrors, AuthFields, AuthMode } from '../../auth/validation'
import PasswordField from './PasswordField'

/** Supabase form controller. Never stores passwords or mutates the guest workspace. */
export default function AuthForm({ mode }: { mode: AuthMode }) {
  const { service, error: restorationError } = useAuth(), navigate = useNavigate()
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [failure, setFailure] = useState('')
  const locked = useRef(false)
  const { t } = useTranslation(), prefix = useId(), form = useRef<HTMLFormElement>(null)
  const [fields, setFields] = useState<AuthFields>({ fullName: '', email: '', password: '', confirmPassword: '' })
  const [errors, setErrors] = useState<AuthErrors>({})
  const registering = mode === 'register'
  const fieldId = (name: keyof AuthFields) => `${prefix}-${name}`
  function change(name: keyof AuthFields, value: string) {
    setFields(current => ({ ...current, [name]: value })); setNotice(''); setFailure('')
    setErrors(current => ({ ...current, [name]: undefined, ...(name === 'password' ? { confirmPassword: undefined } : {}) }))
  }
  if (notice === 'account.verifyEmail') return <section className="auth-card auth-feedback" aria-labelledby={`${prefix}-confirm-title`}><span className="auth-feedback-icon"><Mail aria-hidden="true" /></span><h1 id={`${prefix}-confirm-title`}>{t('authNav.checkInbox')}</h1><p className="auth-description" role="status">{t('account.verifyEmail')}</p><p className="auth-description">{t('authNav.confirmationInstructions')}</p><p className="auth-field-hint">{t('authNav.linkHelp')}</p><Link className="auth-submit" to="/login">{t('auth.backLogin')}</Link><Link className="auth-reset-demo" to="/demo">{t('auth.continueDemo')}</Link></section>
  return <section className="auth-card" aria-labelledby={`${prefix}-title`}>
    <div className="auth-preview-badge"><FlaskConical size={13} aria-hidden="true" />{t('account.access')}</div>
    <h1 id={`${prefix}-title`}>{t(registering ? 'auth.registerTitle' : 'login.welcome')}</h1>
    <p className="auth-description">{t(registering ? 'auth.registerDescription' : 'auth.loginDescription')}</p>
    <form ref={form} noValidate onSubmit={async event => {
      event.preventDefault()
      if (locked.current) return
      const next = validateAuthForm(mode, fields); setErrors(next); setNotice(''); setFailure('')
      const first = Object.keys(next)[0] as keyof AuthFields | undefined
      if (first) { form.current?.querySelector<HTMLInputElement>(`[id="${fieldId(first)}"]`)?.focus(); return }
      if (!service) { setFailure('account.errors.config'); return }
      locked.current = true; setBusy(true)
      try {
        const result = registering ? await service.register(fields.fullName, fields.email, fields.password) : await service.login(fields.email, fields.password)
        if (result.error) setFailure(authError(result.error))
        else if (result.data.session) { setFields(current => ({ ...current, password: '', confirmPassword: '' })); navigate('/dashboard', { replace: true }) }
        else { setFields(current => ({ ...current, password: '', confirmPassword: '' })); setNotice(registering ? 'account.verifyEmail' : 'account.errors.unconfirmed') }
      } catch (error) { setFailure(authError(error)) }
      finally { locked.current = false; setBusy(false) }
    }}>
      {registering && <div className="auth-field"><label htmlFor={fieldId('fullName')}>{t('auth.fullName')}</label><div className={`auth-input-wrap ${errors.fullName ? 'has-error' : ''}`}><UserRound size={17} aria-hidden="true" /><input id={fieldId('fullName')} name="fullName" autoComplete="name" required value={fields.fullName} onChange={event => change('fullName', event.target.value)} placeholder={t('auth.namePlaceholder')} aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? `${fieldId('fullName')}-error` : undefined} /></div>{errors.fullName && <p className="auth-field-error" id={`${fieldId('fullName')}-error`}>{t(errors.fullName)}</p>}</div>}
      <div className="auth-field"><label htmlFor={fieldId('email')}>{t('auth.email')}</label><div className={`auth-input-wrap ${errors.email ? 'has-error' : ''}`}><Mail size={17} aria-hidden="true" /><input id={fieldId('email')} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={fields.email} onChange={event => change('email', event.target.value)} placeholder={t('auth.emailPlaceholder')} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? `${fieldId('email')}-error` : undefined} /></div>{errors.email && <p className="auth-field-error" id={`${fieldId('email')}-error`}>{t(errors.email)}</p>}</div>
      <PasswordField id={fieldId('password')} label={t('auth.password')} value={fields.password} onChange={value => change('password', value)} error={errors.password} autoComplete={registering ? 'new-password' : 'current-password'} hint={t('auth.passwordHint')} />
      {registering && <PasswordField id={fieldId('confirmPassword')} label={t('auth.confirmPassword')} value={fields.confirmPassword} onChange={value => change('confirmPassword', value)} error={errors.confirmPassword} autoComplete="new-password" />}
      {!registering && <div className="auth-options"><Link to="/forgot-password">{t('auth.forgot')}</Link><small id={`${prefix}-persistence`}>{t('account.sessionPersistence')}</small></div>}
      <button disabled={busy} aria-busy={busy} className="auth-submit" type="submit">{busy ? t('account.working') : t(registering ? 'auth.registerSubmit' : 'auth.loginSubmit')}<ArrowRight size={17} aria-hidden="true" /></button>
      {Object.values(errors).some(Boolean) && <p className="auth-error-summary" role="alert">{t('auth.fixErrors')}</p>}
      {notice && <div className="auth-validation-notice" role="status"><Check size={18} aria-hidden="true" /><p>{t(notice)}</p></div>}
      {restorationError && !failure && <p className="auth-error-summary" role="alert">{t(restorationError)}</p>}
      {failure && <p className="auth-error-summary" role="alert">{t(failure)}</p>}
      {!service && !failure && <p className="auth-field-hint">{t('account.errors.config')}</p>}
    </form>
    <p className="auth-alternate">{t(registering ? 'auth.haveAccount' : 'auth.needAccount')} <Link to={registering ? '/login' : '/register'}>{t(registering ? 'auth.loginTab' : 'auth.registerTab')}</Link></p>
    <div className="auth-demo-entry"><span>{t('auth.demoDivider')}</span><Link className="auth-demo-button" to="/demo">{t('auth.continueDemo')}<ArrowRight size={16} aria-hidden="true" /></Link><p>{t('auth.demoHint')}</p></div>
  </section>
}

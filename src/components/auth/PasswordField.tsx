import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function PasswordField({ id, label, value, onChange, error, hint, autoComplete }: {
  id: string; label: string; value: string; onChange: (value: string) => void; error?: string; hint?: string; autoComplete: 'current-password' | 'new-password'
}) {
  const { t } = useTranslation(), [visible, setVisible] = useState(false)
  return <div className="auth-field"><label htmlFor={id}>{label}</label><div className={`auth-input-wrap ${error ? 'has-error' : ''}`}><LockKeyhole size={17} aria-hidden="true" /><input id={id} name={id} type={visible ? 'text' : 'password'} required value={value} onChange={event => onChange(event.target.value)} autoComplete={autoComplete} aria-invalid={Boolean(error)} aria-describedby={[error ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined} /><button type="button" className="auth-password-toggle" aria-pressed={visible} aria-label={t(visible ? 'auth.hidePassword' : 'auth.showPassword', { field: label })} onClick={() => setVisible(current => !current)}>{visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button></div>{hint && <p className="auth-field-hint" id={`${id}-hint`}>{hint}</p>}{error && <p className="auth-field-error" id={`${id}-error`}>{t(error)}</p>}</div>
}

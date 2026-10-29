import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from './AuthContext'
import { authError } from './service'

export function LogoutButton() {
  const { service } = useAuth(), navigate = useNavigate(), { t } = useTranslation()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  return <><button className="button secondary account-logout" disabled={busy} aria-busy={busy} onClick={async () => {
    if (!service || busy) return
    setBusy(true); setError('')
    try { const result = await service.logout(); if (result.error) setError(authError(result.error)); else navigate('/login', { replace: true }) }
    catch (e) { setError(authError(e)) } finally { setBusy(false) }
  }}>{t(busy ? 'account.working' : 'account.logout')}</button>{error && <p className="auth-error-summary" role="alert">{t(error)}</p>}</>
}

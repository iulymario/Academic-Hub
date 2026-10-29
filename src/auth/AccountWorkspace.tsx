import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Card, PageTitle } from '../components/ui'
import { useAuth } from './AuthContext'
import { LogoutButton } from './AccountControls'

export function AccountSettings() {
  const { session } = useAuth(), { t } = useTranslation()
  return <><PageTitle eyebrow={t('account.access')} title={t('account.title')} description={t('authNav.accountBoundary')} /><Card className="account-settings-card"><h2>{t('settings.profile')}</h2><dl className="account-identity"><div><dt>{t('auth.fullName')}</dt><dd>{typeof session?.user.user_metadata.full_name === 'string' ? session.user.user_metadata.full_name : '—'}</dd></div><div><dt>{t('auth.email')}</dt><dd>{session?.user.email}</dd></div></dl><p className="muted">{t('account.localWarning')}</p><div className="account-actions"><LogoutButton /><Link className="button secondary" to="/demo">{t('account.guestAction')}</Link></div></Card></>
}
export function AccountEmpty() {
  const { t } = useTranslation()
  return <><PageTitle eyebrow={t('account.access')} title={t('authNav.emptyTitle')} description={t('authNav.accountBoundary')} /><Card><p className="muted">{t('authNav.emptyText')}</p><div className="account-actions"><Link className="button primary" to="/dashboard">{t('authNav.goDashboard')}</Link><Link className="button secondary" to="/demo">{t('account.guestAction')}</Link></div></Card></>
}

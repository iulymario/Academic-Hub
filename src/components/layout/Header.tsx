import { useAuth } from '../../auth/AuthContext'
import { LogoutButton } from '../../auth/AccountControls'
import LanguageSelector from '../ui/LanguageSelector'
import { useTranslation } from 'react-i18next'
import { Bell, ChevronDown, Menu, Search } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'

export default function Header({ onMenu, name }: { onMenu: () => void; name: string }) { const { t } = useTranslation();
  const { session } = useAuth()
  const [query, setQuery] = useState('')
  const [notifications, setNotifications] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const section = pathname.startsWith('/courses') ? t('common.courses') : pathname === '/study-planner' ? t('common.planner') : pathname === '/settings' ? t('common.settings') : pathname === '/extension-import' ? t('extensionImport.title') : pathname === '/elearning' ? t('common.elearning') : t('common.dashboard')
  return <header className="header">
    <div className="flex items-center gap-4"><button className="icon-button mobile-menu" onClick={onMenu} aria-label={t('layout.openMenu')}><Menu /></button><span className="header-workspace">{t('layout.workspaceLabel')} <span>/</span> <strong>{section}</strong></span></div>
    <div className="header-actions">
      <form className="search-box" onSubmit={e => { e.preventDefault(); navigate(`/courses?q=${encodeURIComponent(query)}`) }}><Search size={17} /><input aria-label={t('header.searchLabel')} placeholder={t('header.search')} value={query} onChange={e => setQuery(e.target.value)} /><kbd>↵</kbd></form>
      {!session && <div className="notification-wrap">
        <button className="icon-button notification-button" aria-label={t('header.notifications')} aria-expanded={notifications} onClick={() => setNotifications(!notifications)}><Bell size={20} /><i /></button>
        {notifications && <div className="notification-panel"><h3>{t('header.calendar')}</h3><p>{t('header.calendarText')}</p><Link to="/study-planner" onClick={() => setNotifications(false)}>{t('header.openPlanner')} →</Link></div>}
      </div>}
      <span className="header-divider" /><LanguageSelector compact />
      {session ? <details className="account-profile-menu" onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus() } }}><summary className="profile-link" aria-label={t('authNav.profileMenu')}><span className="avatar">{name.trim().split(/\s+/).map(n => n[0]).slice(0, 2).join('')}</span><span className="profile-copy"><strong>{name}</strong><small>{t('account.access')}</small></span><ChevronDown size={15} /></summary><div className="account-profile-panel" onClick={event => { if ((event.target as HTMLElement).closest('a')) event.currentTarget.closest('details')?.removeAttribute('open') }}><Link to="/settings">{t('account.title')}</Link><LogoutButton /><Link to="/demo">{t('auth.continueDemo')}</Link></div></details> : <Link className="profile-link" to="/settings" aria-label={t('header.editProfile')}><span className="avatar">{name.trim().split(/\s+/).map(n => n[0]).slice(0, 2).join('')}</span><span className="profile-copy"><strong>{name}</strong><small>{t('header.profile')}</small></span><ChevronDown size={15} /></Link>}
    </div>
  </header>
}

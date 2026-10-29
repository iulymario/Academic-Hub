import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import { useAuth } from '../../auth/AuthContext'
import Header from './Header'

export default function AppLayout({ name }: { name: string }) { const { t } = useTranslation(); const { session } = useAuth(); const [open, setOpen] = useState(false); return <div className="app-shell"><a href="#main" className="skip-link">{t('layout.skip')}</a><Sidebar open={open} close={() => setOpen(false)} /><div className="workspace"><Header name={name} onMenu={() => setOpen(true)} /><main id="main"><p className="local-data-boundary">{t(session ? 'authNav.accountBoundary' : 'account.localBanner')}</p><Outlet /></main><footer className="app-footer"><span>{t('layout.curious')}</span><span>Academic Hub <span className="muted">/</span> {t(session ? 'authNav.accountWorkspace' : 'layout.demoWorkspace')}</span></footer></div></div> }

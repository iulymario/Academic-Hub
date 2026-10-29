import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router-dom'
import { ArrowUpRight, BookOpen, GraduationCap } from 'lucide-react'
import LanguageSelector from '../ui/LanguageSelector'
import './auth.css'

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return <div className="auth-page">
    <aside className="auth-visual" aria-label={t('auth.visualLabel')}>
      <img className="auth-photo" src="/images/library-david-iliff.jpg" alt="" width="1280" height="967" fetchPriority="high" />
      <div className="auth-photo-overlay" />
      <Link to="/demo" className="brand auth-brand" aria-label={t('auth.brandHome')}><span className="brand-icon"><GraduationCap size={25} aria-hidden="true" /></span><span>academic<span className="brand-light">hub</span></span></Link>
      <div className="auth-story"><span className="auth-eyebrow"><BookOpen size={15} aria-hidden="true" />{t('auth.storyEyebrow')}</span><h2>{t('auth.storyTitle')}<br /><span>{t('auth.storyAccent')}</span></h2><p>{t('auth.storyBody')}</p><div className="auth-story-line" /><span className="auth-story-foot">{t('auth.storyFoot')}</span></div>
      <p className="auth-photo-credit">{t('auth.photoBy')} <a href="https://commons.wikimedia.org/wiki/File:Long_Room_Interior,_Trinity_College_Dublin,_Ireland_-_Diliff.jpg" target="_blank" rel="noopener noreferrer">DAVID ILIFF</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0<ArrowUpRight size={11} aria-hidden="true" /></a></p>
    </aside>
    <main className="auth-main" id="auth-main">
      <header className="auth-toolbar"><Link to="/demo" className="auth-back">{t('auth.backDemo')}<ArrowUpRight size={14} aria-hidden="true" /></Link><LanguageSelector compact /></header>
      <div className="auth-content"><nav className="auth-switch" aria-label={t('auth.navigation')}><NavLink to="/login">{t('auth.loginTab')}</NavLink><NavLink to="/register">{t('auth.registerTab')}</NavLink></nav>{children}</div>
      <footer className="auth-footer">{t('auth.footer')}</footer>
    </main>
  </div>
}

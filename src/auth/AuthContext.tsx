import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { authError, authService } from './service'
import type { AuthService } from './service'

interface AuthState { service: AuthService | null; session: Session | null; loading: boolean; recovery: boolean; error: string; clearRecovery: () => void; clearError: () => void }
const AuthContext = createContext<AuthState>({ service: null, session: null, loading: false, recovery: false, error: '', clearRecovery: () => {}, clearError: () => {} })
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children, service = authService }: { children: ReactNode; service?: AuthService | null }) {
  const [session, setSession] = useState<Session | null>(null), [loading, setLoading] = useState(Boolean(service))
  const [recovery, setRecovery] = useState(false), [error, setError] = useState('')
  const version = useRef(0)
  useEffect(() => {
    if (!service) return
    let live = true, initialized = false
    const initialVersion = version.current
    // Never await Supabase calls inside this callback: the SDK holds an auth lock.
    const subscription = service.subscribe(async (event, next) => {
      if (!live) return
      version.current++; setSession(next); if (initialized) setLoading(false)
      if (event === 'SIGNED_IN' && next) setError('')
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT' || !next) setRecovery(false)
    })
    void service.getSession().then(result => {
      if (!live) return
      initialized = true
      if (version.current === initialVersion) setSession(result.data.session)
      if (result.error) { setSession(null); setRecovery(false); setError(authError(result.error)) }
      setLoading(false)
    }).catch(e => { if (live) { initialized = true; setSession(null); setRecovery(false); setError(authError(e)); setLoading(false) } })
    return () => { live = false; subscription.unsubscribe() }
  }, [service])
  return <AuthContext.Provider value={{ service, session, loading, recovery, error, clearRecovery: () => setRecovery(false), clearError: () => setError('') }}>{children}</AuthContext.Provider>
}

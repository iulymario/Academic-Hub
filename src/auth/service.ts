import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './client'

export function authError(error: unknown): string {
  const e = error as { code?: string; name?: string; status?: number; message?: string } | null
  if (e?.code === 'invalid_credentials') return 'account.errors.credentials'
  if (e?.code === 'email_not_confirmed') return 'account.errors.unconfirmed'
  if (['otp_expired', 'flow_state_expired', 'flow_state_not_found', 'bad_code_verifier', 'session_not_found'].includes(e?.code || '')) return 'account.errors.expired'
  if (e?.status === 429 || e?.code?.includes('rate_limit')) return 'account.errors.rate'
  if (e?.code === 'weak_password') return 'account.errors.weak'
  if (e?.code === 'user_already_exists') return 'account.errors.exists'
  if (e?.name === 'AuthRetryableFetchError' || ['TypeError', 'TimeoutError', 'AbortError'].includes(e?.name || '') || e?.status === 0) return 'account.errors.network'
  return 'account.errors.generic'
}
export function createAuthService(client: SupabaseClient) {
  const redirect = (path: string) => new URL(path, window.location.origin).href
  return {
    getSession: async () => {
      // getSession alone does not surface the SDK's initial callback/exchange error.
      const initialized = await client.auth.initialize()
      if (initialized.error) return { data: { session: null }, error: initialized.error }
      return client.auth.getSession()
    },
    subscribe: (listener: Parameters<typeof client.auth.onAuthStateChange>[0]) => client.auth.onAuthStateChange(listener).data.subscription,
    getUser: () => client.auth.getUser(),
    login: (email: string, password: string) => client.auth.signInWithPassword({ email: email.trim(), password }),
    register: (name: string, email: string, password: string) => client.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() }, emailRedirectTo: redirect('/auth/callback') } }),
    logout: () => client.auth.signOut({ scope: 'local' }),
    reset: (email: string) => client.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect('/update-password') }),
    updatePassword: (password: string) => client.auth.updateUser({ password }),
  }
}
export type AuthService = ReturnType<typeof createAuthService>
export const authService = supabase ? createAuthService(supabase) : null

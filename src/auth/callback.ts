/** Public diagnostics only. Never retain the code, token, raw URL or server error description. */
export type CallbackIntent = { kind: 'verification' | 'recovery' | 'invalid' | 'error'; error?: string }
export function inspectCallback(url: string): CallbackIntent {
  try {
    const parsed = new URL(url, 'http://localhost'), query = parsed.searchParams, fragment = new URLSearchParams(parsed.hash.slice(1))
    const code = query.get('error_code') || fragment.get('error_code') || query.get('error') || fragment.get('error')
    if (code) return { kind: 'error', error: ['otp_expired', 'flow_state_expired', 'flow_state_not_found'].includes(code) ? 'account.errors.expired' : 'authNav.invalidLink' }
    if (query.get('type') === 'recovery' || fragment.get('type') === 'recovery' || parsed.pathname === '/update-password') return { kind: 'recovery' }
    if (parsed.pathname === '/auth/callback' && query.getAll('code').length === 1 && query.get('code')?.trim() && !query.has('token_hash') && !fragment.has('access_token')) return { kind: 'verification' }
  } catch { /* Unsupported or malformed callbacks fail closed. */ }
  return { kind: 'invalid' }
}
// Capture only intent before the SDK exchanges/removes the PKCE code from the URL.
export const initialCallbackIntent = typeof window === 'undefined' ? { kind: 'invalid' } as CallbackIntent : inspectCallback(window.location.href)

export function publicConfig(env: Record<string, unknown>): { url: string; key: string } | null {
  const url = String(env.VITE_SUPABASE_URL || '').trim()
  const key = String(env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim()
  if (/YOUR_PROJECT|REPLACE_WITH/i.test(url + key)) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return null
    if (key.startsWith('sb_publishable_') && key.length > 25) return { url, key }
    // Legacy anon JWTs are public; service_role JWTs and sb_secret keys are never accepted.
    const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (key.split('.').length === 3 && payload.role === 'anon') return { url, key }
  } catch { /* Missing, malformed or unsafe configuration. Never print values. */ }
  return null
}

/** Fail the build before Vite could embed an accidentally supplied privileged key. */
export function assertPublicKeyOnly(env: Record<string, string | undefined>) {
  for (const key of [env.VITE_SUPABASE_PUBLISHABLE_KEY, env.VITE_SUPABASE_ANON_KEY]) {
    if (!key) continue
    let privileged = key.trim().startsWith('sb_secret_')
    try {
      const role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role
      if (role && role !== 'anon') privileged = true
    } catch { /* Runtime validation handles malformed public values. */ }
    if (privileged) throw new Error('A privileged Supabase key was configured for the frontend. Remove it and use a publishable or public anon key. No key value is logged.')
  }
}

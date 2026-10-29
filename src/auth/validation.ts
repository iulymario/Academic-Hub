export type AuthMode = 'login' | 'register'
export interface AuthFields { fullName: string; email: string; password: string; confirmPassword: string }
export type AuthErrors = Partial<Record<keyof AuthFields, string>>
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 128
/** Local form checks only. No authentication, I/O, logging or persistence. */
export function validateAuthForm(mode: AuthMode, fields: AuthFields): AuthErrors {
  const errors: AuthErrors = {}
  if (mode === 'register' && !fields.fullName.trim()) errors.fullName = 'auth.errors.nameRequired'
  else if (mode === 'register' && fields.fullName.trim().length > 100) errors.fullName = 'auth.errors.nameLong'
  if (!fields.email.trim()) errors.email = 'auth.errors.emailRequired'
  else if (fields.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = 'auth.errors.emailInvalid'
  if (!fields.password) errors.password = 'auth.errors.passwordRequired'
  else if (fields.password.length < MIN_PASSWORD_LENGTH || fields.password.length > MAX_PASSWORD_LENGTH) errors.password = 'auth.errors.passwordLength'
  if (mode === 'register') {
    if (!fields.confirmPassword) errors.confirmPassword = 'auth.errors.confirmRequired'
    else if (fields.password !== fields.confirmPassword) errors.confirmPassword = 'auth.errors.passwordMismatch'
  }
  return errors
}

import { useEffect } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

/** Keep native form validation messages in the application's selected language. */
export function useFormValidation() {
  const { t, i18n } = useTranslation()
  useEffect(() => {
    document.querySelectorAll<HTMLInputElement>('input').forEach(input => input.setCustomValidity(''))
  }, [i18n.resolvedLanguage])
  return {
    onInvalid: (event: FormEvent<HTMLFormElement>) => {
      const input = event.target as HTMLInputElement
      if (!input.validity || !input.setCustomValidity) return
      const key = input.validity.valueMissing ? 'required' : input.validity.typeMismatch ? 'email' : 'invalid'
      input.setCustomValidity(t(`validation.${key}`))
    },
    onInput: (event: FormEvent<HTMLFormElement>) => {
      const input = event.target as HTMLInputElement
      input.setCustomValidity?.('')
    },
  }
}

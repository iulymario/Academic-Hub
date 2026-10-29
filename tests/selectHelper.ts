import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
// jsdom lacks these browser APIs used by Radix focus/pointer positioning.
if (!HTMLElement.prototype.scrollIntoView) HTMLElement.prototype.scrollIntoView = () => {}
if (!HTMLElement.prototype.hasPointerCapture) HTMLElement.prototype.hasPointerCapture = () => false
if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => {}
if (!HTMLElement.prototype.releasePointerCapture) HTMLElement.prototype.releasePointerCapture = () => {}
export async function selectOption(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, value: string) {
  trigger.focus()
  await user.keyboard('{Enter}')
  const option = (await screen.findAllByRole('option')).find(item => item.getAttribute('data-value') === value)
  if (!option) throw new Error(`Missing select option: ${value}`)
  await user.click(option)
}

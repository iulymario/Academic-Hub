import * as Primitive from '@radix-ui/react-select'
import { Children, isValidElement, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import './Select.css'

interface Props {
  value: string; onValueChange: (value: string) => void; children: ReactNode
  id?: string; disabled?: boolean; name?: string
  'aria-label'?: string; 'aria-describedby'?: string
}
/** Shared select-only combobox. Radix owns keyboard/typeahead/focus behavior.
 * Native dialogs need their portal inside the top layer, rather than behind it. */
export default function Select({ value, onValueChange, children, ...props }: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [container, setContainer] = useState<HTMLElement | undefined>()
  const options = Children.toArray(children).filter(isValidElement<{ value: string; children: ReactNode; disabled?: boolean; lang?: string }>)
  return <Primitive.Root value={value || '__empty'} onValueChange={next => onValueChange(next === '__empty' ? '' : next)} disabled={props.disabled} name={props.name} onOpenChange={open => { if (open) setContainer(trigger.current?.closest('dialog') || undefined) }}>
    <Primitive.Trigger {...props} ref={trigger} value={value} className="ah-select-trigger"><Primitive.Value /><Primitive.Icon><ChevronDown size={16} aria-hidden="true" /></Primitive.Icon></Primitive.Trigger>
    <Primitive.Portal container={container}><Primitive.Content className="ah-select-popup" position="popper" sideOffset={6} collisionPadding={12} onEscapeKeyDown={event => event.stopPropagation()}>
      <Primitive.ScrollUpButton className="ah-select-scroll"><ChevronUp size={16} /></Primitive.ScrollUpButton>
      <Primitive.Viewport>{options.map(option => <Primitive.Item key={option.props.value} data-value={option.props.value} value={option.props.value || '__empty'} disabled={option.props.disabled} lang={option.props.lang} className="ah-select-option">
        <Primitive.ItemText>{option.props.children}</Primitive.ItemText><Primitive.ItemIndicator><Check size={16} aria-hidden="true" /></Primitive.ItemIndicator>
      </Primitive.Item>)}</Primitive.Viewport>
      <Primitive.ScrollDownButton className="ah-select-scroll"><ChevronDown size={16} /></Primitive.ScrollDownButton>
    </Primitive.Content></Primitive.Portal>
  </Primitive.Root>
}

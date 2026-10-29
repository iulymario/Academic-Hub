import { useTranslation } from 'react-i18next'
import Select from './Select'
import './TimePicker.css'
export default function TimePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const [hour, minute] = value.split(':')
  return <fieldset className="time-picker"><legend>{t('planner.time')} <span>{t('refinement.timeFormat')}</span></legend>
    <div className="time-picker-controls"><Select aria-label={t('refinement.hours')} value={hour} onValueChange={next => onChange(`${next}:${minute}`)}>{Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(part => <option key={part} value={part}>{part}</option>)}</Select><span aria-hidden="true">:</span>
    <Select aria-label={t('refinement.minutes')} value={minute} onValueChange={next => onChange(`${hour}:${next}`)}>{Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map(part => <option key={part} value={part}>{part}</option>)}</Select></div>
  </fieldset>
}

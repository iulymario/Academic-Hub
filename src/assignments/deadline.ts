export interface AssignmentDeadline { value?: string; dateOnly?: boolean; past: boolean }
/** Never guess a timestamp from arbitrary Moodle text. Explicit ISO offsets can be localized safely. */
export function assignmentDeadline(raw: string | undefined, now = new Date()): AssignmentDeadline {
  if (!raw) return { past: false }
  const text = raw.trim().replace(/^(?:due(?: date)?|deadline|termen(?: de predare)?|data limită)\s*:\s*/iu, '')
  const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
  if (validDate(text)) {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
    return { value: text, dateOnly: true, past: text < today }
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(text) && validDate(text.slice(0, 10)) && Number.isFinite(Date.parse(text))) {
    return { value: text, past: Date.parse(text) < now.getTime() }
  }
  // A clearly named calendar date well in the past is enough for an "appears passed" warning,
  // but not for inventing an exact timezone/time from the text. Keep the visible text verbatim.
  const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const match = normalized.match(/^(?:(?:luni|marti|miercuri|joi|vineri|sambata|duminica|monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\s+)?(\d{1,2})\s+([a-z]+)\s+(\d{4})(?:,?\s+\d{1,2}:\d{2}(?:\s*[ap]m)?)?$/)
  const months = ['ianuarie january', 'februarie february', 'martie march', 'aprilie april', 'mai may', 'iunie june', 'iulie july', 'august', 'septembrie september', 'octombrie october', 'noiembrie november', 'decembrie december']
  if (match) {
    const month = months.findIndex(names => names.split(' ').includes(match[2])) + 1
    const day = `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`
    if (month && validDate(day)) return { past: now.getTime() - Date.parse(day) > 2 * 86_400_000 }
  }
  return { past: false }
}

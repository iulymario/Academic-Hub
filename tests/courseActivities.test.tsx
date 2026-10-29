import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrowserSectionsView from '../src/components/ui/BrowserSectionsView'
import i18n, { i18nReady } from '../src/i18n'

const url = (module: string, id: number) => `https://elearning.unitbv.ro/mod/${module}/view.php?id=${id}`
const sections = [
  { id: 'id:10', title: 'General', activities: [
    { title: 'Introducere.pdf', type: 'file', extension: 'pdf', url: url('resource', 1) },
    { title: 'Notițe seminar', type: 'resource', extension: 'docx', url: url('resource', 2) },
    { title: 'Prezentare', type: 'file', extension: 'pptx', url: url('resource', 3) },
    { title: 'Date contabile', type: 'file', extension: 'xlsx', url: url('resource', 4) },
    { title: 'Document fără format', type: 'file', url: url('resource', 5) },
    // Even a PDF-looking assignment must remain an assignment, never a document.
    { title: 'Proiect final.pdf', type: 'assignment', extension: 'pdf', deadlineText: 'Termen: 20 octombrie 2026, 23:59', url: url('assign', 6) },
    { title: 'Anunțuri', type: 'announcement', url: url('forum', 7) },
  ] },
  { id: 'id:11', title: 'Informații generale', activities: [
    { title: 'Forum de discuții', type: 'forum', url: url('forum', 8) },
    { title: 'Bibliografie', type: 'link', url: url('url', 9) },
    { title: 'Materiale suplimentare', type: 'folder', url: url('folder', 10) },
    { title: 'Test de verificare', type: 'quiz', url: url('quiz', 11) },
  ] },
  { id: 'id:12', title: 'Seminare', activities: [] },
  { id: 'id:13', title: 'Resurse suplimentare', activities: [
    { title: '<img src=x onerror=alert(1)>', type: 'link', url: 'https://evil.example/mod/url/view.php?id=12' },
  ] },
]
beforeEach(async () => { await i18nReady; await i18n.changeLanguage('ro'); localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const row = (title: string) => within(screen.getByText(title).closest('li')!)

it('uses imported types and known format badges, while keeping assignments out of documents', async () => {
  const user = userEvent.setup()
  render(<BrowserSectionsView sections={sections} />)
  expect(screen.getByRole('heading', { name: 'General' })).toBeTruthy()
  expect(row('Introducere.pdf').getByText('PDF')).toBeTruthy()
  expect(row('Notițe seminar').getByText('DOCX')).toBeTruthy()
  expect(row('Prezentare').getByText('PPTX')).toBeTruthy()
  expect(row('Date contabile').getByText('XLSX')).toBeTruthy()
  expect(row('Document fără format').queryByText(/PDF|DOCX|PPTX|XLSX/)).toBe(null)
  expect(row('Proiect final.pdf').getByText('Temă')).toBeTruthy()
  expect(row('Proiect final.pdf').queryByText('PDF')).toBe(null)
  expect(row('Proiect final.pdf').getByText('Termen: 20 octombrie 2026, 23:59')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /^Documente/ }))
  expect(screen.queryByRole('link', { name: /Proiect final/ })).toBe(null)
  expect(screen.getAllByRole('link')).toHaveLength(5)
  expect(screen.getByRole('button', { name: /^Documente/ }).getAttribute('aria-pressed')).toBe('true')
})

it('filters/searches instantly across collapsed sections and resets without changing imported records or storage', async () => {
  const before = JSON.stringify(sections), user = userEvent.setup()
  localStorage.setItem('untouched-course-catalog', before)
  render(<BrowserSectionsView sections={sections} />)
  const search = screen.getByRole('searchbox', { name: 'Caută în activitățile importate' })
  await user.type(search, 'discutii')
  expect(screen.getByRole('button', { name: 'Informații generale' }).getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByRole('link', { name: /Forum de discuții/ })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Introducere/ })).toBe(null)
  await user.click(screen.getByRole('button', { name: /^Linkuri/ }))
  expect(screen.getByRole('heading', { name: 'Nicio activitate găsită' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Resetează filtrele' }))
  expect((search as HTMLInputElement).value).toBe('')
  expect(screen.getByRole('button', { name: /^Toate/ }).getAttribute('aria-pressed')).toBe('true')
  expect(JSON.stringify(sections)).toBe(before)
  expect(localStorage.getItem('untouched-course-catalog')).toBe(before)
})

it('supports native keyboard collapse/expand controls with labelled panel relationships', async () => {
  const user = userEvent.setup()
  render(<BrowserSectionsView sections={sections} />)
  const general = screen.getByRole('button', { name: 'General' })
  expect(general.getAttribute('aria-expanded')).toBe('true')
  expect(document.getElementById(general.getAttribute('aria-controls')!)?.getAttribute('aria-labelledby')).toBe(general.id)
  general.focus()
  await user.keyboard('{Enter}')
  expect(general.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('link', { name: /Introducere/ })).toBe(null)
  await user.keyboard(' ')
  expect(general.getAttribute('aria-expanded')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'Restrânge toate' }))
  expect(screen.queryAllByRole('link')).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Extinde toate' }))
  expect(screen.getAllByRole('link')).toHaveLength(11)
})

it('keeps exact source text and only exposes validated same-origin links with clear new-tab names', async () => {
  const user = userEvent.setup()
  render(<BrowserSectionsView sections={sections} />)
  const link = screen.getByRole('link', { name: /Deschide în UNITBV: Introducere.pdf/ })
  expect(link.getAttribute('href')).toBe(url('resource', 1))
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  expect(link.getAttribute('aria-label')).toContain('filă nouă')
  await user.click(screen.getByRole('button', { name: 'Extinde toate' }))
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  expect(document.querySelector('img')).toBe(null)
  expect(row('<img src=x onerror=alert(1)>').getByText('Link indisponibil')).toBeTruthy()
  expect(row('<img src=x onerror=alert(1)>').queryByRole('link')).toBe(null)
})

it('switches all new controls and type labels instantly while preserving search and source titles', async () => {
  const user = userEvent.setup()
  render(<BrowserSectionsView sections={sections} />)
  await user.type(screen.getByRole('searchbox'), 'Proiect')
  await act(async () => { await i18n.changeLanguage('en') })
  expect((screen.getByRole('searchbox', { name: 'Search imported activities' }) as HTMLInputElement).value).toBe('Proiect')
  expect(screen.getByText('Proiect final.pdf')).toBeTruthy()
  expect(row('Proiect final.pdf').getByText('Assignment')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^Assignments/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Collapse all' })).toBeTruthy()
  expect(screen.getByText('Metadata only')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Clear search' }))
  await user.click(screen.getByRole('button', { name: /^Announcements/ }))
  expect(screen.getByText('Anunțuri')).toBeTruthy()
  expect(screen.getByText('Forum de discuții')).toBeTruthy()
})

it('shows Page with its own icon/label in Links and pages, without file or assignment actions', async () => {
  const user = userEvent.setup()
  render(<BrowserSectionsView sections={[{ id: 'id:44', title: 'General', activities: [{ title: 'Anunțuri', type: 'announcement', url: url('forum', 7) }, { title: 'Teme proiect', type: 'page', url: url('page', 28673) }] }]} />)
  expect(row('Teme proiect').getByText('Pagină')).toBeTruthy()
  expect(row('Teme proiect').queryByText('Nedescărcat')).toBeNull()
  expect(row('Teme proiect').queryByRole('button')).toBeNull()
  expect(row('Teme proiect').getByRole('link').getAttribute('href')).toBe(url('page', 28673))
  await user.click(screen.getByRole('button', { name: /^Linkuri și pagini/ }))
  expect(screen.getAllByText('Anunțuri').every(node => !node.closest('li'))).toBe(true); expect(screen.getByText('Teme proiect')).toBeTruthy()
  await act(async () => { await i18n.changeLanguage('en') })
  expect(row('Teme proiect').getByText('Page')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^Links and pages/ }).getAttribute('aria-pressed')).toBe('true')
})

import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/dom'

afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); vi.resetModules() })
async function popup() {
  document.body.innerHTML = readFileSync('extension/popup.html', 'utf8').match(/<body>([\s\S]*?)<\/body>/)![1]
  const sendMessage = vi.fn(async (message: { type: string }) => message.type === 'state' ? { ok: true, courses: [] } :
    message.type === 'detect' ? { ok: true, courses: [{ title: '<img src=x onerror=alert(1)>', professor: 'Actual name', url: 'https://elearning.unitbv.ro/course/view.php?id=123', source: 'unitbv-visible-dom' }], skipped: 1 } : { ok: true, opened: true })
  const set = vi.fn(async () => {})
  vi.stubGlobal('chrome', { runtime: { sendMessage }, storage: { local: { get: vi.fn(async () => ({})), set } } })
  await import('../extension/popup.js')
  return { sendMessage, set, user: userEvent.setup() }
}
it('supports both popup languages, renders page text safely and requires review before handing off', async () => {
  const { user, sendMessage, set } = await popup()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'state' })
  expect((screen.getByRole('button', { name: 'Importă în Academic Hub' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Detectează cursurile' }))
  await waitFor(() => expect(document.getElementById('status')!.textContent).toContain('Cursuri detectate: 1'))
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  expect(document.querySelector('img')).toBe(null)
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByRole('button', { name: 'Detect courses' })).toBeTruthy()
  expect(set).toHaveBeenCalledWith({ language: 'en' })
  const importButton = screen.getByRole('button', { name: 'Import to Academic Hub' }) as HTMLButtonElement
  expect(importButton.disabled).toBe(true)
  await user.click(screen.getByRole('checkbox'))
  expect(importButton.disabled).toBe(false)
  await user.click(importButton)
  await waitFor(() => expect(sendMessage).toHaveBeenCalledWith({ type: 'import', origin: 'http://localhost:5173' }))
  expect(document.getElementById('status')!.textContent).toContain('confirmation page was opened')
})
it('clears stale courses and exposes detection errors', async () => {
  const { user, sendMessage } = await popup()
  sendMessage.mockResolvedValueOnce({ ok: false, error: 'notUnitbv' } as any)
  await user.click(screen.getByRole('button', { name: 'Detectează cursurile' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('fila activă'))
  expect(document.querySelectorAll('#courses li')).toHaveLength(0)
  expect((screen.getByRole('button', { name: 'Importă în Academic Hub' }) as HTMLButtonElement).disabled).toBe(true)
})

it('opens the recommended course listing only on its explicit button click, with RO/EN labels', async () => {
  const { user, sendMessage } = await popup()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'state' })
  await user.click(screen.getByRole('button', { name: 'Deschide cursurile UNITBV' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'openCourses' })
  expect(sendMessage).not.toHaveBeenCalledWith({ type: 'detect' })
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByRole('button', { name: 'Open UNITBV courses' })).toBeTruthy()
})

it('separates popup communication failures from missing links and displays sanitized numeric diagnostics', async () => {
  const { user, sendMessage } = await popup()
  sendMessage.mockRejectedValueOnce(new Error('Internal runtime message'))
  await user.click(screen.getByRole('button', { name: 'Detectează cursurile' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('comunica cu extensia'))
  sendMessage.mockResolvedValueOnce({ ok: false, error: 'missingLinks', diagnostics: { attempts: 9, cards: 4, missingLinks: 4, html: '<script>secret</script>' } } as any)
  await user.click(screen.getByRole('button', { name: 'Detectează cursurile' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('lipsesc linkuri valide'))
  expect(document.getElementById('diagnostics')!.textContent).toContain('4 carduri evaluate')
  expect(document.getElementById('diagnostics')!.textContent).not.toContain('secret')
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByRole('alert').textContent).toContain('valid UNITBV course links are missing')
})

it('previews sections and activities only after Sync current course, safely renders their text and requires consent', async () => {
  const { user, sendMessage } = await popup()
  const course = { title: 'Etica în afaceri', url: 'https://elearning.unitbv.ro/course/view.php?id=123', source: 'unitbv-visible-dom', sections: [
    { id: 'number:0', title: 'General', position: 0, activities: [{ title: '<img src=x onerror=alert(1)>.pdf', type: 'file', extension: 'pdf', url: 'https://elearning.unitbv.ro/mod/resource/view.php?id=7' }] },
  ] }
  sendMessage.mockResolvedValueOnce({ ok: true, courses: [course], skipped: 0 } as any)
  await user.click(screen.getByRole('button', { name: 'Sincronizează materia deschisă' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'syncCourse' })
  expect(screen.getByRole('heading', { name: 'Secțiune: General' })).toBeTruthy()
  expect(screen.getByText(/Niciun fișier nu a fost descărcat/)).toBeTruthy()
  expect(document.querySelector('img')).toBe(null)
  expect((screen.getByRole('button', { name: 'Importă în Academic Hub' }) as HTMLButtonElement).disabled).toBe(true)
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByRole('button', { name: 'Sync current course' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Section: General' })).toBeTruthy()
})

it('shows and copies only safe page diagnostics for an unsupported-page failure', async () => {
  const { user, sendMessage } = await popup()
  sendMessage.mockResolvedValueOnce({ ok: false, error: 'unsupportedPage', diagnostics: { pathname: '/my/courses.php', courseId: '239', headingExists: null, sectionCount: 0, activityCount: 0, reason: 'course_path', html: 'must not copy' } } as any)
  await user.click(screen.getByRole('button', { name: 'Sincronizează materia deschisă' }))
  expect(screen.getByRole('alert').textContent).toContain('Ești pe lista materiilor')
  expect(document.getElementById('diagnostics')!.textContent).toContain('/my/courses.php')
  expect(document.getElementById('diagnostics')!.textContent).toContain('course_path')
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  await user.click(screen.getByRole('button', { name: 'Copiază diagnosticul' }))
  expect(write).toHaveBeenCalledWith(JSON.stringify({ pathname: '/my/courses.php', courseId: '239', headingExists: null, sectionCount: 0, activityCount: 0, reason: 'course_path', field: '' }))
  expect(write.mock.calls[0][0]).not.toContain('must not copy')
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByRole('alert').textContent).toContain('You are on the course listing')
  write.mockRestore()
})

it('explains that assignment submission stays on UNITBV, in both languages, without submission messages or buttons', async () => {
  const { user, sendMessage } = await popup()
  expect(screen.getByText(/Predarea și verificarea stării se fac pe pagina oficială UNITBV/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Predă pe UNITBV|Submit to UNITBV/ })).toBeNull()
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByText(/Submit and verify status on the official UNITBV page/)).toBeTruthy()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'state' })
})

it('offers explicit bulk synchronization in both languages without automatically starting it', async () => {
  const { user, sendMessage } = await popup()
  expect(screen.getByRole('button', { name: 'Sincronizează tot' })).toBeTruthy()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'state' })
  await user.selectOptions(document.getElementById('language')!, 'en')
  await user.click(screen.getByRole('button', { name: 'Synchronize all' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'syncAllUnifiedStart', origin: 'http://localhost:5173' })
})

it('inspects folders only on an explicit click and keeps file import review required in RO/EN', async () => {
  const { user, sendMessage } = await popup()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'state' })
  await user.selectOptions(document.getElementById('language')!, 'en')
  const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239', folderUrl = 'https://elearning.unitbv.ro/mod/folder/view.php?id=70'
  const course = { title: 'Finanțe', url: courseUrl, source: 'unitbv-visible-dom', sections: [{ id: 'id:2', title: 'General', position: 0, activities: [{ title: 'Folder', type: 'folder', url: folderUrl }, { title: 'Seminar.pdf', type: 'file', url: 'https://elearning.unitbv.ro/pluginfile.php/100/mod_folder/content/0/Seminar.pdf', parentFolderUrl: folderUrl, extension: 'pdf' }] }] }
  sendMessage.mockResolvedValueOnce({ ok: true, courses: [course], skipped: 0 } as any)
  await user.click(screen.getByRole('button', { name: 'Read current folder' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'folderInspect' })
  expect(screen.getByRole('button', { name: 'Download document: Seminar.pdf' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Download document: Folder' })).toBeNull()
  expect((screen.getByRole('button', { name: 'Import to Academic Hub' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: 'View folder contents' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'folderOpen', courseUrl, folderUrl })
  await user.selectOptions(document.getElementById('language')!, 'ro')
  expect(screen.getByRole('button', { name: 'Citește folderul deschis' })).toBeTruthy()
})

it('keeps only student primary actions outside collapsed advanced options and opens only a selected local Hub', async () => {
  const { user, sendMessage } = await popup()
  const advanced = document.getElementById('advanced') as HTMLDetailsElement
  expect(advanced.open).toBe(false)
  for (const id of ['detect', 'syncCourse', 'folderInspect', 'syncAllView', 'openCourses', 'import']) expect(document.getElementById(id)!.closest('details')).toBe(advanced)
  expect(document.getElementById('syncAll')!.closest('details')).toBeNull()
  expect(document.getElementById('openHub')!.closest('details')).toBeNull()
  expect(document.getElementById('unifiedStatus')!.textContent).toContain('nu este verificată')
  await user.click(screen.getByRole('button', { name: 'Deschide Academic Hub' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'openHub', origin: 'http://localhost:5173' })
  await user.selectOptions(document.getElementById('language')!, 'en')
  expect(screen.getByText('Advanced options')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Synchronize all' })).toBeTruthy()
})

import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Synthetic Moodle markup, not a capture of the student's authenticated page.
const subjects = [
  ['ASD – IE 2', 'Vlad MONESCU'], ['ECONOMETRIE – SEMINAR', 'Eliza NICHIFOR'],
  ['Etica în afaceri', 'Alexandra ZAMFIR'], ['Finanțe', 'Gheorghița DINCA'],
]
const url = (index: number) => `https://elearning.unitbv.ro/course/view.php?id=${101 + index}`
function fixture(wrapper: (content: string, index: number) => string) {
  return `<div class="block_myoverview">${subjects.map(([title, teacher], index) => wrapper(
    `<h3 class="coursename"><a href="${url(index)}">${title}</a></h3><div class="teachers"><a>${teacher}</a></div>`, index)).join('')}</div>`
}
async function detect(pathname = '/my/') {
  const script = readFileSync('extension/content-script.js', 'utf8')
  const result = new Function('location', `return (\n${script}\n)`)({ origin: 'https://elearning.unitbv.ro', pathname })
  await vi.advanceTimersByTimeAsync(3200)
  return result
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); document.body.replaceChildren() })

it.each([
  ['card with course ID', (content: string, index: number) => `<div class="card" data-course-id="${101 + index}">${content}</div>`],
  ['course content root', (content: string) => `<div data-region="course-content">${content}</div>`],
  ['course info container', (content: string) => `<div class="course-info-container">${content}</div>`],
  ['standard coursebox', (content: string) => `<div class="coursebox">${content}</div>`],
] as const)('detects four visible courses in %s markup', async (_name, wrapper) => {
  document.body.innerHTML = fixture(wrapper)
  const result = await detect()
  expect(result.courses).toEqual(subjects.map(([title, professor], index) => ({ title, professor, url: url(index), source: 'unitbv-visible-dom' })))
})

it.each(['/my/', '/my/courses.php'])('supports real upstream Moodle coursecard/view-cards structure on %s', async pathname => {
  // Based on Moodle MOODLE_405_STABLE core_course/coursecard and block_myoverview/view-cards.
  // Synthetic IDs and course text; no authenticated UNITBV HTML or files are used.
  document.body.innerHTML = `<div data-region="courses-view">${subjects.map(([title], index) => `
    <div class="card course-card" data-region="course-content" data-course-id="${101 + index}">
      <a href="${url(index)}" tabindex="-1"><div class="card-img-top"><span class="sr-only">${title}</span></div></a>
      <div class="card-body course-info-container"><a href="${url(index)}" class="aalink coursename">
        <span class="sr-only">Course name</span><span class="multiline" title="${title}">
          <span class="sr-only">${title}</span><span aria-hidden="true">${title}</span>
        </span></a><span class="categoryname">Category, not a professor</span></div>
    </div>`).join('')}</div>`
  const result = await detect(pathname)
  expect(result.courses).toEqual(subjects.map(([title], index) => ({ title, url: url(index), source: 'unitbv-visible-dom' })))
  expect(result.diagnostics).toMatchObject({ attempts: 9, cards: 4, validCourseLinks: 4 })
})

it('detects cards loaded after the click and stops all retries after the bounded window', async () => {
  document.body.innerHTML = '<div class="block_myoverview"></div>'
  setTimeout(() => { document.body.innerHTML = fixture(content => `<div class="coursebox">${content}</div>`) }, 1200)
  const result = await detect('/my/courses.php')
  expect(result.courses).toHaveLength(4)
  expect(result.diagnostics.attempts).toBe(9)
  expect(vi.getTimerCount()).toBe(0)
  document.body.replaceChildren()
  await vi.advanceTimersByTimeAsync(10000)
  expect(vi.getTimerCount()).toBe(0)
})

it('distinguishes absent cards, missing valid links and unsupported title markup', async () => {
  document.body.innerHTML = '<div class="block_myoverview"></div>'
  expect(await detect()).toMatchObject({ error: 'noCards', diagnostics: { cards: 0, attempts: 9 } })
  document.body.innerHTML = '<div class="card" data-course-id="101"><h3 class="coursename">Title with no link</h3></div>'
  expect(await detect()).toMatchObject({ error: 'missingLinks', diagnostics: { missingLinks: 1 } })
  document.body.innerHTML = `<div class="card" data-course-id="101"><a href="${url(0)}"><img alt="not visible title text" src="x"></a></div>`
  expect(await detect()).toMatchObject({ error: 'unsupported', diagnostics: { unsupportedCards: 1 } })
  document.body.innerHTML = '<main>Unknown layout</main>'
  expect(await detect()).toMatchObject({ error: 'unsupported' })
})

it('validates actual links rather than inventing URLs from card IDs, and deduplicates nested/repeated cards', async () => {
  document.body.innerHTML = `<div data-region="course-content">${fixture((content, index) => `
    <div class="card" data-course-id="${101 + index}"><div class="course-info-container">${content}</div></div>`)}
    <div class="coursebox"><a class="coursename" href="${url(0)}&unused=discard#fragment">ASD – IE 2</a></div>
    <div class="card" data-course-id="999"><span class="coursename">No real URL</span></div>
    <div class="coursebox"><a href="https://example.com/course/view.php?id=444">Wrong origin</a></div>
    <div class="coursebox" style="display:none"><a href="https://elearning.unitbv.ro/course/view.php?id=555">Hidden course</a></div>
  </div>`
  const result = await detect()
  expect(result.courses).toHaveLength(4)
  expect(result.courses[0]).toMatchObject({ professor: 'Vlad MONESCU' })
  expect(result.courses.map((course: { url: string }) => course.url)).toEqual(subjects.map((_, index) => url(index)))
  expect(result.diagnostics.missingLinks).toBe(2)
})

it('supports standalone course-name anchors and relative real links without fabricating teachers', async () => {
  document.body.innerHTML = '<a class="coursename" href="../course/view.php?id=101">ASD – IE 2</a>'
  expect((await detect('/my/courses.php')).courses).toEqual([{ title: 'ASD – IE 2', url: url(0), source: 'unitbv-visible-dom' }])
})

it('does not attach another card’s title or teacher when a broad container has only one valid course link', async () => {
  document.body.innerHTML = `<div data-region="course-content">
    <div class="card" data-course-id="999"><h3 class="coursename">Missing-link course</h3><span class="teacher-name">Different teacher</span></div>
    <div class="card" data-course-id="101"><a class="coursename" href="${url(0)}">ASD – IE 2</a></div>
  </div>`
  expect((await detect()).courses).toEqual([{ title: 'ASD – IE 2', url: url(0), source: 'unitbv-visible-dom' }])
})

it('reads explicitly labelled visible professor text without guessing from category or unlabelled personal text', async () => {
  document.body.innerHTML = `<div class="card" data-course-id="101"><a class="coursename" href="${url(0)}">ASD – IE 2</a>
    <div class="course-info-container"><span class="teacher">Profesor: Vlad MONESCU</span><p>Other unlabelled text</p></div></div>`
  expect((await detect()).courses[0].professor).toBe('Vlad MONESCU')
})

it('discovers ASD in an enrolled overview list with named links but no card wrappers', async () => {
  document.body.innerHTML = `<div class="block_myoverview"><div role="listitem"><a href="${url(0)}">ASD – IE 2</a></div></div><div class="block_recentlyaccessedcourses"><a href="${url(1)}">Recent only</a></div>`
  const result = await detect('/my/courses.php')
  expect(result.courses).toEqual([{ title: 'ASD – IE 2', url: url(0), source: 'unitbv-visible-dom' }])
  expect(result.courses[0].professor).toBeUndefined()
})
it('does not invent ASD from an image-only or hidden overview link', async () => {
  document.body.innerHTML = `<div class="block_myoverview"><a href="${url(0)}"><img alt="ASD"></a><a hidden href="${url(1)}">Hidden course</a></div>`
  expect((await detect('/my/courses.php')).courses).toBeUndefined()
})
